"use client";

import Image from "next/image";
import { galleryHost } from "@/lib/gallery";
import { useRef, useState } from "react";
import { useTranslations } from "next-intl";

type ImageItem = { id: string; url: string; name: string };

export default function GalleryPage({
  initialImages,
  initialHasMore,
}: {
  initialImages: ImageItem[];
  initialHasMore: boolean;
}) {
  const t = useTranslations("gallery");
  const [images, setImages] = useState<ImageItem[]>(initialImages);
  const [hasMore, setHasMore] = useState(initialHasMore);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const offset = useRef(initialImages.length);
  const isLoadingRef = useRef(false);

  async function loadMore() {
    if (!hasMore || isLoadingRef.current) return;

    isLoadingRef.current = true;
    setFailed(false);
    setLoading(true);
    try {
      const res = await fetch(`/api/gallery?skip=${offset.current}`);
      if (!res.ok) throw new Error();
      const data = await res.json();
      const batch: ImageItem[] = data.images;
      offset.current += batch.length;
      setImages((prev) => {
        const seen = new Set(prev.map((image) => image.id));
        return [...prev, ...batch.filter((image) => !seen.has(image.id))];
      });
      setHasMore(data.hasMore);
    } catch {
      setFailed(true);
    } finally {
      isLoadingRef.current = false;
      setLoading(false);
    }
  }

  return (
    <div className="flex flex-col items-center pt-10 pb-10 px-4 w-full">
      <div className="flex flex-col justify-center items-center text-white">
        <h1 className="font-third text-[50px] text-shadow-[4px_6px_8px_rgba(0,0,0,0.5)]">
          {t("title")}
        </h1>
        <h3 className="font-second text-[50px] -translate-y-12">
          {t("subtitle")}
        </h3>
      </div>

      {images.length === 0 ? (
        <p className="text-center text-sm text-white/80">{t("empty")}</p>
      ) : (
        <div className="w-full max-w-4xl columns-2 sm:columns-3 md:columns-4 gap-4 -translate-y-5">
          {images.map((image, index) => (
            <div
              key={image.id}
              className="mb-4 break-inside-avoid overflow-hidden rounded-2xl bg-border/40"
            >
              <Image
                src={image.url}
                alt={image.name}
                width={384}
                height={512}
                sizes="(max-width: 639px) 48vw, (max-width: 767px) 32vw, 220px"
                loading={index < 2 ? "eager" : "lazy"}
                unoptimized={
                  !image.url.startsWith(`https://${galleryHost}/`) ||
                  image.url.includes("?")
                }
                className="h-auto w-full"
              />
            </div>
          ))}
        </div>
      )}

      {hasMore && (
        <div className="text-center" aria-live="polite">
          {failed && (
            <p role="alert" className="mb-2 text-sm font-bold text-[#49352d]">
              {t("error")}
            </p>
          )}
          <button
            type="button"
            disabled={loading}
            onClick={loadMore}
            className="min-h-12 rounded-full bg-[#49352d] px-7 py-3 font-bold text-white hover:bg-[#61483e] disabled:opacity-70"
          >
            {loading ? t("loading") : t("loadMore")}
          </button>
        </div>
      )}
    </div>
  );
}
