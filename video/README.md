# Vertical wardrobe demo

A 20-second, 1080 × 1920 Remotion video at 30 fps. Five four-second scenes show the wardrobe problem, adding a garment photo with suggested metadata and manual editing, filtering the catalog, creating an outfit, and finding the saved outfit in the calendar. The screens use existing photos in `public/demo-items`.

Render the video:

```sh
npx remotion render video/index.ts WardrobeDemo video/wardrobe-demo.mp4
```

Render the preview frame:

```sh
npx remotion still video/index.ts WardrobeDemo video/preview.png --frame=505
```
