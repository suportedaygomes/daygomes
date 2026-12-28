"use client";

import { useEffect } from "react";
import Link from "next/link";

export default function PainelError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[painel]", error);
  }, [error]);

  return (
    <main className="safe-screen mx-auto flex min-h-dvh w-full max-w-lg flex-col justify-center gap-5 px-5 py-10">
      <h1 className="text-2xl font-semibold tracking-tight">Não foi possível carregar o painel</h1>
      <p className="text-sm leading-7 text-muted">
        Houve uma falha ao abrir esta página. Atualize para tentar de novo. Se você instalou o app
        no celular, feche o app por completo e abra outra vez para pegar a versão mais recente.
      </p>
      <div className="flex flex-wrap gap-3">
        <button type="button" className="btn-primary" onClick={() => reset()}>
          Tentar de novo
        </button>
        <button
          type="button"
          className="btn-secondary"
          onClick={() => {
            window.location.href = "/painel";
          }}
        >
          Recarregar painel
        </button>
        <Link href="/login" className="btn-secondary">
          Ir para login
        </Link>
      </div>
    </main>
  );
}