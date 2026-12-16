"use client";

export function PrintButton() {
  return (
    <button onClick={() => window.print()} className="btn-secondary mt-5 w-full print:hidden">
      Desar o imprimir / Guardar o imprimir (PDF)
    </button>
  );
}
