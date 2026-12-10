import Link from "next/link";
import { Brand } from "@/components/brand";

export default function NotFound() {
  return <main className="account-page"><Brand /><section className="panel stack"><h1 className="text-3xl">Page unavailable</h1><p>This page could not be found or your account cannot access it.</p><Link href="/workspace" className="button primary">My workspaces</Link></section></main>;
}
