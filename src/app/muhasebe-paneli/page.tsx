import { redirect } from "next/navigation";

/** Reklamda yazılacak kısa adres: soraldanismanlik.com/muhasebe-paneli */
export default function ShortAddress() {
  redirect("/tr/muhasebe-paneli");
}
