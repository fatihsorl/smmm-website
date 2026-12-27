"use client";

import { setBackend } from "@/components/yonetim/store";
import YonetimApp from "@/components/yonetim/YonetimApp";
import { demoRequest } from "@/lib/office/demo";

// Ekranlar yüklenmeden önce bağlanır; demo sayfasından gerçek panele hiçbir istek gidemez.
setBackend(demoRequest);

export default function DemoApp() {
  return <YonetimApp demo />;
}
