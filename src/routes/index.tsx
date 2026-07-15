import { createFileRoute } from "@tanstack/react-router";
import { Dashboard } from "@/components/Dashboard";

export const Route = createFileRoute("/")({
  component: Dashboard,
  head: () => ({
    meta: [
      { title: "داشبورد تصاريح ومخالفات الحفر" },
      { name: "description", content: "داشبورد تفاعلية شاملة لتصاريح ومخالفات الحفر مع إحصائيات ورسوم بيانية وخريطة" },
    ],
  }),
});
