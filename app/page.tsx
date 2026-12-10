import Link from "next/link";
import { ArrowDownRight, ArrowRight, ArrowUpRight, Blocks, Box, CodeXml, GraduationCap, Network, ShieldCheck, UsersRound } from "lucide-react";
import { Brand } from "@/components/brand";

const services = [
  { icon: Network, name: "IT & infrastructure", copy: "Managed support, networks, servers, CCTV and workplace technology." },
  { icon: CodeXml, name: "Software & digital", copy: "Web and mobile applications, integrations and business workflow automation." },
  { icon: ShieldCheck, name: "Cloud & cybersecurity", copy: "Cloud migrations, identity, backups and security assessments." },
  { icon: Box, name: "Technology procurement", copy: "Equipment sourcing, installation, warranty and ongoing support." },
  { icon: UsersRound, name: "Talent & hiring", copy: "Technical hiring, vetted specialists and coordinated delivery teams." },
  { icon: GraduationCap, name: "Academy & training", copy: "Practical technology training for individuals and teams." },
];

export default function Home() {
  return (
    <>
      <header className="public-header">
        <div className="container header-inner">
          <Brand />
          <nav aria-label="Main navigation"><a href="#services">Services</a><a href="#process">How it works</a><Link href="/workspace">Workspace</Link></nav>
          <Link href="/account" className="button secondary header-login">Sign in <ArrowUpRight size={15} /></Link>
        </div>
      </header>
      <main>
        <section className="hero">
          <div className="container hero-inner">
            <div>
              <p className="eyebrow"><span /> Managed technology services</p>
              <h1>Technology.<br /><strong>Simplified.</strong></h1>
              <p className="hero-copy">One partner for your IT, software, equipment and people. From the first assessment to ongoing support, Nexovanta manages the work and keeps you informed.</p>
              <div className="hero-actions">
                <Link href="/workspace?start=requests" className="button primary">Start a request <ArrowRight size={18} /></Link>
                <a href="#services" className="button secondary">Explore services <ArrowDownRight size={17} /></a>
              </div>
            </div>
            <div className="hero-art" aria-hidden="true">
              <div className="grid-plane" />
              <div className="orbit orbit-outer" /><div className="orbit orbit-inner" />
              <div className="art-center"><Blocks strokeWidth={1.05} /></div>
              <div className="art-node node-a"><Network size={23} /></div><div className="art-node node-b"><CodeXml size={23} /></div>
              <div className="art-node node-c"><ShieldCheck size={23} /></div><div className="art-node node-d"><Box size={23} /></div>
            </div>
          </div>
        </section>
        <section className="container public-section" id="services">
          <div className="section-heading">
            <div><p className="eyebrow">Services</p><h2>One team across your technology.</h2></div>
            <p>From everyday support to setting up a new site, we scope the work and coordinate the specialists and suppliers you need.</p>
          </div>
          <div className="service-grid">
            {services.map(({ icon: Icon, name, copy }) => <article className="panel service-card" key={name}><span className="icon-box"><Icon size={20} /></span><h3>{name}</h3><p>{copy}</p></article>)}
          </div>
        </section>
        <section className="process-section" id="process">
          <div className="container public-section">
            <div className="section-heading"><div><p className="eyebrow">How it works</p><h2>From request to resolution.</h2></div></div>
            <ol className="process-grid">
              <li><h3>Describe what you need</h3><p>Tell us the outcome you want. We’ll ask for the technical details we need to scope the work.</p></li>
              <li><h3>Review the scope</h3><p>Nexovanta assesses the requirement and shares the approach, quotation and delivery plan in your workspace.</p></li>
              <li><h3>Track delivery and support</h3><p>Follow milestones, access documents and contact Nexovanta for ongoing support.</p></li>
            </ol>
            <Link className="button primary" href="/workspace?start=requests">Tell us what you need <ArrowRight size={17} /></Link>
          </div>
        </section>
      </main>
      <footer className="container public-footer"><Brand /><p>Peshawar, Khyber Pakhtunkhwa</p><p>Founded by Tasneem Ulhaq</p></footer>
    </>
  );
}
