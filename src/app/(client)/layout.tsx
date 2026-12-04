import Header from "@/components/layout/Header";
import Footer from "@/components/layout/Footer";

/** Pages du site : header, contenu, footer. */
export default function ClientLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Header />
      <main className="flex-1 flex flex-col">{children}</main>
      <Footer />
    </>
  );
}
