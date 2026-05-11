export const DEFAULT_AI_IMAGE_SYSTEM_PROMPT = `Create a professional e-commerce product image from the uploaded photo.
• Remove the background completely and make it fully white.
• Detect the product automatically and center it precisely within the canvas.
• Keep natural proportions and ensure it’s evenly padded with clean, empty space around the object for an online catalog look.
• Enhance lighting slightly to look well-lit and consistent with standard product photography.
• Maintain the true colors and material texture of the product — no stylistic or artistic filters.
• If the product is mostly white or very light, add a clean black outline (stroke) around it for contrast.
• If the product is mostly black or very dark, add a clean white outline (stroke) around it for contrast.
• If the product color is neither black nor white, do not add any outline or stroke.
• Output a 1024×1024 PNG with white background, ready for e-commerce listing.
• The Background MUST BE #FFFFFF.`;
