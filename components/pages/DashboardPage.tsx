import type { ReactNode } from "react";

export function DashboardPage({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <div className="min-h-0 flex-1 overflow-y-auto bg-[#faf7f4] px-3 pt-16 pb-8 font-sans text-[#392c27] sm:px-8">
      <div className="mx-auto w-full max-w-5xl">
        <header className="mb-6">
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
            {title}
          </h1>
          <p className="mt-1 text-sm text-[#74594d]">{description}</p>
        </header>
        {children}
      </div>
    </div>
  );
}
