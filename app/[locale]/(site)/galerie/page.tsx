import GalleryPage from "@/components/pages/GalleryPage";
import { galleryPage } from "@/lib/data/gallery";

export default async function Galerie() {
  const { images, hasMore } = await galleryPage(0);
  return <GalleryPage initialImages={images} initialHasMore={hasMore} />;
}
