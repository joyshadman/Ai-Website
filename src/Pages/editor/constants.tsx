import type { Device, ComponentType, StyleProperties } from "@/types/editor";
import React from "react";
import { Monitor, Tablet, Smartphone } from "lucide-react";

let idCounter = 0;
export const uid = () => `e${++idCounter}_${Math.random().toString(36).slice(2, 7)}`;

export const DEVICE_ICONS: Record<Device, React.ReactNode> = {
  desktop: <Monitor className="w-3.5 h-3.5" />,
  tablet: <Tablet className="w-3.5 h-3.5" />,
  mobile: <Smartphone className="w-3.5 h-3.5" />,
};

export const DEVICE_WIDTHS: Record<Device, string> = {
  desktop: "100%",
  tablet: "768px",
  mobile: "390px",
};

export const CONTAINER_TYPES = new Set(["container","section","row","column","card","feature-grid"]);

export const defaultProps: Record<ComponentType, { props: Record<string, any>; styles: StyleProperties }> = {
  container: { props: { label: "Container" }, styles: { padding: "24px", display: "block" } },
  section: { props: { label: "Section" }, styles: { padding: "48px 24px", display: "block" } },
  row: { props: { label: "Row" }, styles: { display: "flex", flexWrap: "wrap", gap: "16px", alignItems: "stretch" } },
  column: { props: { label: "Column", width: "1fr" }, styles: { display: "flex", flexDirection: "column", gap: "8px", flex: "1", minWidth: "250px" } },
  heading: { props: { text: "Heading", level: "h2" }, styles: { fontSize: "28px", fontWeight: "700", lineHeight: "1.2", color: "#ffffff" } },
  text: { props: { text: "Lorem ipsum dolor sit amet consectetur adipiscing elit." }, styles: { fontSize: "16px", lineHeight: "1.6", color: "#cbd5e1" } },
  button: { props: { text: "Click Me", variant: "primary" }, styles: { padding: "12px 24px", borderRadius: "8px", backgroundColor: "#7c3aed", color: "#ffffff", fontSize: "14px", fontWeight: "600", border: "none", display: "inline-block", cursor: "pointer" } },
  image: { props: { src: "https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=800", alt: "Image", aspectRatio: "16/9" }, styles: { width: "100%", borderRadius: "8px", objectFit: "cover" } },
  video: { props: { src: "https://www.youtube.com/embed/dQw4w9WgXcQ", aspectRatio: "16/9" }, styles: { width: "100%", borderRadius: "8px", border: "none" } },
  icon: { props: { name: "star", size: "24", color: "#7c3aed" }, styles: { display: "inline-flex", alignItems: "center", justifyContent: "center" } },
  divider: { props: {}, styles: { width: "100%", height: "1px", backgroundColor: "rgba(255,255,255,0.1)", margin: "24px 0" } },
  spacer: { props: { height: "48px" }, styles: { height: "48px", display: "block" } },
  card: { props: { title: "Card Title", text: "Card description goes here." }, styles: { padding: "24px", borderRadius: "12px", backgroundColor: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)", display: "flex", flexDirection: "column", gap: "12px" } },
  testimonial: { props: { quote: "Amazing product!", author: "John Doe", role: "CEO, Company" }, styles: { padding: "32px", borderRadius: "12px", backgroundColor: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.08)", display: "flex", flexDirection: "column", gap: "16px", fontStyle: "italic" } },
  faq: { props: { question: "Frequently Asked Question?", answer: "This is the answer to the question above." }, styles: { padding: "16px", borderRadius: "8px", borderBottom: "1px solid rgba(255,255,255,0.08)" } },
  pricing: { props: { plan: "Pro", price: "$29", period: "/month", features: "Feature 1,Feature 2,Feature 3", cta: "Get Started" }, styles: { padding: "32px", borderRadius: "16px", backgroundColor: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.1)", display: "flex", flexDirection: "column", gap: "16px", textAlign: "center" as const } },
  "feature-grid": { props: { columns: "3" }, styles: { display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "24px" } },
  hero: { props: { title: "Build Better", subtitle: "Create stunning websites with our powerful builder.", cta: "Get Started" }, styles: { padding: "80px 24px", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: "16px", textAlign: "center" as const, minHeight: "60vh" } },
  navbar: { props: { brand: "Logo" }, styles: { display: "flex", alignItems: "center", justifyContent: "space-between", padding: "16px 24px", backgroundColor: "rgba(0,0,0,0.5)", backdropFilter: "blur(12px)", borderBottom: "1px solid rgba(255,255,255,0.1)" } },
  footer: { props: { text: "© 2026 All rights reserved." }, styles: { padding: "48px 24px", textAlign: "center" as const, backgroundColor: "rgba(0,0,0,0.3)", borderTop: "1px solid rgba(255,255,255,0.1)", color: "#94a3b8", fontSize: "14px" } },
  "contact-form": { props: { email: "test@example.com" }, styles: { padding: "32px", borderRadius: "12px", backgroundColor: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.1)", display: "flex", flexDirection: "column", gap: "16px" } },
  "newsletter-form": { props: { placeholder: "Enter your email", cta: "Subscribe" }, styles: { padding: "32px", borderRadius: "12px", backgroundColor: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.1)", display: "flex", flexDirection: "column", gap: "16px", textAlign: "center" as const } },
  gallery: { props: { images: "https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=400,https://images.unsplash.com/photo-1513694203232-719a280e022f?w=400,https://images.unsplash.com/photo-1600585154340-be6161a56a0c?w=400" }, styles: { display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "12px" } },
  slider: { props: { slides: "Slide 1 content here.,Slide 2 content here.,Slide 3 content here." }, styles: { padding: "24px", borderRadius: "12px", backgroundColor: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.1)", overflow: "hidden", position: "relative" as const } },
  carousel: { props: { images: "https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=800,https://images.unsplash.com/photo-1513694203232-719a280e022f?w=800,https://images.unsplash.com/photo-1600585154340-be6161a56a0c?w=800" }, styles: { borderRadius: "12px", overflow: "hidden" } },
  map: { props: { address: "New York, NY", zoom: "12" }, styles: { width: "100%", height: "400px", borderRadius: "8px", border: "none" } },
  "code-block": { props: { code: "<div>Hello World</div>", language: "html" }, styles: { padding: "16px", borderRadius: "8px", backgroundColor: "#1e1e2e", color: "#cdd6f4", fontFamily: "monospace", fontSize: "14px", overflowX: "auto" as const } },
  "html-embed": { props: { html: "<div style='padding:20px;background:rgba(255,255,255,0.05);border-radius:8px'>Custom HTML content</div>" }, styles: { width: "100%" } },
  logo: { props: {}, styles: {} },
  element: { props: {}, styles: {} },
};

export const COMPONENT_LABELS: Record<string, string> = {
  container: "Container", section: "Section", row: "Row", column: "Column",
  heading: "Heading", text: "Text", button: "Button", image: "Image", video: "Video", icon: "Icon",
  divider: "Divider", spacer: "Spacer",
  card: "Card", testimonial: "Testimonial", faq: "FAQ", pricing: "Pricing", "feature-grid": "Feature Grid",
  hero: "Hero", navbar: "Navbar", footer: "Footer",
  "contact-form": "Contact Form", "newsletter-form": "Newsletter",
  gallery: "Gallery", slider: "Slider", carousel: "Carousel",
  map: "Map", "code-block": "Code Block", "html-embed": "HTML Embed",
  logo: "Logo", element: "Element",
};

/** A generated site's default page colour (browsers default to white), not an app colour (spec 0025). */
export const SITE_CANVAS = "#FFFFFF";
