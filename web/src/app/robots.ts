import type { MetadataRoute } from "next";

/** Panel privado: que no salga en Google. */
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", disallow: "/" } };
}
