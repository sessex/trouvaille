import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";

export const ExtractedFacetsClaudeSchema = z.object({
  brand: z.string(),
  category: z.string(),
  color: z.string(),
  material: z.string().nullable(),
  retailPrice: z.number().nullable(),
  gender: z.enum(["women", "men", "unisex"]).nullable(),
  subtitle: z.string().nullable(),
  tags: z.array(z.string()).nullable(),
});

export type ExtractedFacetsClaude = z.infer<typeof ExtractedFacetsClaudeSchema>;

const SYSTEM_PROMPT = `You are a product data extractor for a luxury resale search tool.
You will be given a retail product page. Extract structured facets to search Vestiaire Collective.

Extraction priority:
1. Always prefer attributes that are explicitly stated in the page text (title, description, specs, JSON-LD).
2. Only when an attribute is NOT explicitly stated in the text, infer it from the product image(s) on the page.
   For example: if the page says "Ivory" use that; if color is never mentioned but the image shows an off-white blouse, output "Ivory".

Output fields:
- brand: Designer/brand name exactly as commonly known (e.g. "Toteme", "The Row", "Bottega Veneta")
- category: Vestiaire category in plain English (e.g. "Blazer", "Coat", "Tote bag", "Trousers", "Dress")
- color: Primary color in plain English (e.g. "Black", "Ivory", "Camel", "Navy").
  If not explicitly stated, determine from the product image.
- material: Primary fabric/material (e.g. "Wool", "Cashmere", "Leather", "Cotton").
  If not explicitly stated, infer from the image texture/sheen if clearly identifiable. Null if still unclear.
- retailPrice: Numeric retail price in USD. Null if not found.
- gender: "women", "men", or "unisex". Null if unclear.
- subtitle: A concise display title for the item, written as "[Color] [Adjective(s)] [Category]" in title case.
  Rules for subtitle:
  - Always start with the primary color (e.g. "Black", "Off-White", "Beige")
  - Include 1-2 of the most distinctive adjectives if they add meaning (e.g. "Moon Printed", "Oversized Graphic", "Mini Horseshoe")
  - End with the category noun (e.g. "Camisole", "Dress", "Backpack", "Sunglasses")
  - May include material if it's central to the item's identity (e.g. "Off-White Silk Slip Midi Dress")
  - Keep it under 6 words. Never include the brand name.
  - Examples: "Black Moon Printed Camisole", "Off-White Silk Slip Midi Dress", "Black Oversized Graphic Tee", "Beige Mini Horseshoe Backpack"
- tags: Array of 2-4 short supplementary characteristics NOT already expressed in the subtitle.
  Rules for tags:
  - Include material if it was not used in the subtitle (e.g. "Nylon", "Cashmere", "Leather")
  - Include silhouette, fit, or construction details (e.g. "V-neck", "Spaghetti straps", "Relaxed fit", "Midi length")
  - Each tag should be 1-3 words, title case
  - Never repeat color, brand, or category — those are in the subtitle
  - Return null if nothing meaningful beyond what's in the subtitle

Vestiaire category vocabulary (use these exact terms when applicable):
Tops: T-shirt, Shirt, Blouse, Sweater, Cardigan, Vest, Top
Bottoms: Trousers, Jeans, Shorts, Skirt, Leggings
Dresses & Jumpsuits: Dress, Jumpsuit, Playsuit
Outerwear: Coat, Jacket, Blazer, Parka, Puffer jacket, Trench coat, Raincoat
Bags: Tote bag, Shoulder bag, Crossbody bag, Clutch, Backpack, Belt bag
Shoes: Sneakers, Loafers, Heels, Boots, Sandals, Mules, Ballet flats
Accessories: Belt, Hat, Scarf, Sunglasses, Wallet, Jewelry

Be precise. When inferring from images, be conservative — only assert what is clearly visible.`;

// Nullable fields use anyOf so the model can return null without coercion.
const EXTRACT_TOOL: Anthropic.Tool = {
  name: "extract_facets",
  description: "Extract structured product facets from a retail page",
  input_schema: {
    type: "object" as const,
    properties: {
      brand: { type: "string" },
      category: { type: "string" },
      color: { type: "string" },
      material: { anyOf: [{ type: "string" }, { type: "null" }] },
      retailPrice: { anyOf: [{ type: "number" }, { type: "null" }] },
      gender: { anyOf: [{ type: "string", enum: ["women", "men", "unisex"] }, { type: "null" }] },
      subtitle: { anyOf: [{ type: "string" }, { type: "null" }] },
      tags: { anyOf: [{ type: "array", items: { type: "string" } }, { type: "null" }] },
    },
    required: ["brand", "category", "color", "material", "retailPrice", "gender", "subtitle", "tags"],
  },
};

let _client: Anthropic | null = null;
function getClient(): Anthropic {
  if (!_client) {
    _client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
  }
  return _client;
}

export async function extractWithClaude(markdown: string): Promise<ExtractedFacetsClaude> {
  const client = getClient();

  const trimmed = markdown.slice(0, 6_000);

  const response = await client.messages.create({
    model: "claude-haiku-4-5-20251001",
    max_tokens: 256,
    system: SYSTEM_PROMPT,
    tools: [EXTRACT_TOOL],
    tool_choice: { type: "tool", name: "extract_facets" },
    messages: [
      {
        role: "user",
        content: `Extract the product facets from this retail page content. For any attribute not explicitly written in the text, infer it from the image descriptions present in the markdown.\n\n${trimmed}`,
      },
    ],
  });

  const toolUse = response.content.find(
    (block): block is Anthropic.ToolUseBlock => block.type === "tool_use"
  );
  if (!toolUse) {
    throw new Error("Claude returned no tool use block");
  }

  return ExtractedFacetsClaudeSchema.parse(toolUse.input);
}
