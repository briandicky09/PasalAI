import { redirect } from "next/navigation";

export default function ConsoleRedirectPage(): never {
  redirect("/app");
}
