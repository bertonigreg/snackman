import { createFileRoute } from "@tanstack/react-router";
import { ChonkGame } from "@/components/chonk-game";

export const Route = createFileRoute("/")({ component: Home });

function Home() {
  return <ChonkGame />;
}
