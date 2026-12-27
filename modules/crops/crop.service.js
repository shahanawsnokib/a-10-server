import { categories } from "../../utils/harvest.js";
import { fail, text, optionalText } from "../../utils/http.js";

export function cropFields(body) {
  const name = text(body.name, "Crop name");
  if (!categories.includes(body.category)) fail(400, "Choose a valid crop category.");
  return {
    name,
    nameKey: name.toLowerCase(), // Unique index prevents differently cased duplicates.
    category: body.category,
    season: text(body.season, "Season"),
    description: optionalText(body.description, "Description", 500),
    image: optionalText(body.image, "Image URL", 1000),
  };
}
