import type { Job } from "@/db/schema";

const words = { draft: "Draft", open: "Open", closed: "Closed" };

export const StageTag = ({ stage }: { stage: Job["status"] }) => (
  <span className={`stage ${stage}`}>{words[stage]}</span>
);
