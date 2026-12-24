import { createFileRoute } from "@tanstack/react-router";
import { BharatMap } from "@/components/bharat-map";

export const Route = createFileRoute("/")({ component: Home });

function Home() {
  return (
    <main className="app-shell relative w-full overflow-hidden bg-paper text-ink">
      <BharatMap />
    </main>
  );
}
