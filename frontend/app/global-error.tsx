'use client';

/**
 * Fallback terakhir saat root layout/provider gagal dimuat. Komponen ini
 * menggantikan seluruh dokumen, jadi style ditulis inline dan tidak memakai
 * context bahasa.
 */
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="id" translate="no">
      <body
        style={{
          margin: 0,
          minHeight: '100dvh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '24px',
          background: '#070b10',
          color: '#e2e8f0',
          fontFamily: 'system-ui, -apple-system, Segoe UI, Roboto, sans-serif'
        }}
      >
        <div style={{ width: '100%', maxWidth: '420px', textAlign: 'center' }}>
          <h1 style={{ margin: 0, fontSize: '22px', fontWeight: 700 }}>Halaman gagal dimuat</h1>
          <p style={{ margin: '10px 0 0', fontSize: '14px', lineHeight: 1.6, color: '#94a3b8' }}>
            Terjadi kesalahan tak terduga. Muat ulang halaman untuk melanjutkan. / An unexpected error occurred. Reload
            the page to continue.
          </p>
          <div style={{ marginTop: '24px', display: 'flex', gap: '10px', justifyContent: 'center' }}>
            <button
              type="button"
              onClick={() => reset()}
              style={{
                height: '44px',
                padding: '0 18px',
                borderRadius: '12px',
                border: '1px solid rgba(16,185,143,0.35)',
                background: 'rgba(16,185,143,0.15)',
                color: '#7de3c3',
                fontSize: '13px',
                fontWeight: 600,
                cursor: 'pointer'
              }}
            >
              Coba lagi
            </button>
            <button
              type="button"
              onClick={() => window.location.reload()}
              style={{
                height: '44px',
                padding: '0 18px',
                borderRadius: '12px',
                border: '1px solid rgba(255,255,255,0.12)',
                background: 'rgba(255,255,255,0.04)',
                color: '#e2e8f0',
                fontSize: '13px',
                fontWeight: 500,
                cursor: 'pointer'
              }}
            >
              Muat ulang
            </button>
          </div>
          {error.digest ? (
            <p style={{ marginTop: '18px', fontFamily: 'monospace', fontSize: '11px', color: '#475569' }}>
              Ref: {error.digest}
            </p>
          ) : null}
        </div>
      </body>
    </html>
  );
}
