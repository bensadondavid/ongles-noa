"use client";

import { useEffect, useMemo, useState } from "react";
import { Trash2, ImagePlus } from "lucide-react";
import { toast } from "sonner";
import { DashboardPage } from "./DashboardPage";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

type ImageItem = { id: string; url: string; name: string };

export default function ImagesPage() {
  const [images, setImages] = useState<ImageItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [files, setFiles] = useState<File[]>([]);
  const [uploading, setUploading] = useState(false);
  const [imageToDelete, setImageToDelete] = useState<ImageItem | null>(null);

  const previews = useMemo(
    () => files.map((f) => URL.createObjectURL(f)),
    [files],
  );

  useEffect(() => {
    const fetchImages = async () => {
      setLoading(true);
      try {
        const res = await fetch("/api/dashboard/add-image");
        if (!res.ok) throw new Error();
        const data = await res.json();
        setImages(data.images);
      } catch {
        toast.error("Impossible de charger les images");
      } finally {
        setLoading(false);
      }
    };
    fetchImages();
  }, []);

  useEffect(() => {
    return () => {
      previews.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [previews]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFiles(e.target.files ? Array.from(e.target.files) : []);
  };

  const uploadImage = async () => {
    if (files.length === 0) return;
    setUploading(true);
    try {
      const formData = new FormData();
      files.forEach((file) => formData.append("file", file));
      const res = await fetch("/api/dashboard/add-image", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Erreur lors de l'ajout");
        return;
      }
      setImages((prev) => [...data.images, ...prev]);
      setFiles([]);
      toast.success(
        data.images.length > 1 ? "Images ajoutées" : "Image ajoutée",
      );
    } catch {
      toast.error("Erreur lors de l'ajout");
    } finally {
      setUploading(false);
    }
  };

  const deleteImage = async (id: string) => {
    try {
      const res = await fetch(`/api/dashboard/add-image?id=${id}`, {
        method: "DELETE",
      });
      if (!res.ok) throw new Error();
      setImages((prev) => prev.filter((image) => image.id !== id));
      toast.success("Image supprimée");
    } catch {
      toast.error("Erreur lors de la suppression");
    }
  };

  return (
    <DashboardPage
      title="Galerie"
      description="Les photos publiées sont visibles sur le site."
    >
      <section className="rounded-2xl bg-white p-3 sm:p-5">
        <label className="flex min-h-32 cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-[#bca493] bg-[#fcf9f6] p-4 text-center hover:bg-[#f6eee8] focus-within:ring-2 focus-within:ring-[#604439]">
          <ImagePlus size={24} aria-hidden className="text-[#604439]" />
          <span className="text-sm font-semibold">
            {files.length ? "Changer la sélection" : "Choisir des photos"}
          </span>
          <span className="text-xs leading-5 text-[#74594d]">
            JPEG, PNG, WebP ou AVIF · 8 Mo par photo
          </span>
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp,image/avif"
            multiple
            disabled={uploading}
            onChange={handleFileChange}
            onClick={(e) => {
              e.currentTarget.value = "";
            }}
            className="sr-only"
          />
        </label>
        {files.length > 0 && (
          <>
            <h2 className="mt-4 text-sm font-semibold">
              Sélection à publier ({files.length})
            </h2>
            <ul className="my-3 flex gap-2 overflow-x-auto pb-2">
              {previews.map((url, i) => (
                <li
                  key={url}
                  className="size-24 shrink-0 overflow-hidden rounded-xl"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={url}
                    alt={files[i].name}
                    className="size-full object-cover"
                  />
                </li>
              ))}
            </ul>
            <div className="flex flex-wrap justify-end gap-2">
              <Button
                variant="ghost"
                className="min-h-11 rounded-xl"
                onClick={() => setFiles([])}
                disabled={uploading}
              >
                Annuler
              </Button>
              <Button
                className="min-h-11 flex-1 rounded-xl bg-[#604439] px-5 text-white hover:bg-[#49352d] sm:flex-none"
                onClick={uploadImage}
                disabled={uploading}
              >
                {uploading
                  ? "Envoi en cours…"
                  : files.length === 1
                    ? "Publier la photo"
                    : "Publier les photos"}
              </Button>
            </div>
          </>
        )}
      </section>
      <section className="mt-7">
        <h2 className="mb-3 text-lg font-semibold">
          Photos publiées{" "}
          {!loading && (
            <span className="ml-1 text-sm font-medium text-[#74594d]">
              {images.length}
            </span>
          )}
        </h2>
        {loading ? (
          <p role="status" className="text-sm text-[#74594d]">
            Chargement…
          </p>
        ) : !images.length ? (
          <p className="rounded-2xl bg-white p-6 text-center text-sm text-[#74594d]">
            Aucune photo publiée.
          </p>
        ) : (
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 sm:gap-4">
            {images.map((image) => (
              <li
                key={image.id}
                className="relative aspect-square overflow-hidden rounded-2xl bg-[#efe6df]"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  loading="lazy"
                  src={image.url}
                  alt={image.name}
                  className="size-full object-cover"
                />
                <button
                  onClick={() => setImageToDelete(image)}
                  aria-label={`Supprimer la photo ${image.name}`}
                  className="absolute right-2 bottom-2 grid size-11 place-items-center rounded-xl bg-white/95 text-[#604439] shadow-sm hover:text-red-800 focus-visible:ring-2"
                >
                  <Trash2 size={17} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
      <AlertDialog
        open={imageToDelete !== null}
        onOpenChange={(open) => {
          if (!open) setImageToDelete(null);
        }}
      >
        <AlertDialogContent className="max-h-[90dvh] overflow-y-auto rounded-3xl bg-[#faf7f4] font-sans text-[#392c27]">
          <AlertDialogHeader>
            <AlertDialogTitle>Supprimer cette photo ?</AlertDialogTitle>
            <AlertDialogDescription className="text-[#74594d]">
              Cette action est irréversible. L&apos;image sera définitivement
              supprimée.
            </AlertDialogDescription>
          </AlertDialogHeader>
          {imageToDelete && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={imageToDelete.url}
              alt={imageToDelete.name}
              className="mx-auto max-h-[35dvh] rounded-xl object-contain"
            />
          )}
          <AlertDialogFooter>
            <AlertDialogCancel className="min-h-11 rounded-xl bg-white">
              Annuler
            </AlertDialogCancel>
            <AlertDialogAction
              className="min-h-11 rounded-xl bg-red-800 text-white hover:bg-red-900"
              onClick={() => {
                if (imageToDelete) deleteImage(imageToDelete.id);
                setImageToDelete(null);
              }}
            >
              Supprimer
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </DashboardPage>
  );
}
