import { Inter } from "next/font/google";

// Inter atsisiunčiamas kūrimo metu ir patiekiamas iš šio domeno – užklausos į Google naršyklėje nesiunčiamos (kaip mordas.lt).
export const interLatin = Inter({ subsets: ["latin", "latin-ext"], display: "swap", variable: "--font-inter" });
