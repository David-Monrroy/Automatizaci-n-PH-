import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";

import { FormValidationGuard } from "@/components/forms/form-validation-guard";

import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Gestión PH",
  description: "Administración segura de propiedad horizontal",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="es">
      <body className={`${geistSans.variable} ${geistMono.variable}`}><FormValidationGuard />{children}</body>
    </html>
  );
}
