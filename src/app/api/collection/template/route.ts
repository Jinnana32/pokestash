import { buildTemplateCsv } from "@/lib/csv/template";

export async function GET() {
  const csv = buildTemplateCsv();
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition":
        'attachment; filename="pokestash-collection-template.csv"',
    },
  });
}
