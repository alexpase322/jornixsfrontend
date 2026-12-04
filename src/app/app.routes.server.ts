import { RenderMode, ServerRoute } from '@angular/ssr';

export const serverRoutes: ServerRoute[] = [
  // --- RUTAS DINÁMICAS (Renderizado en Cliente) ---
  // Estas rutas dependen de IDs que no existen al momento de compilar (build),
  // por lo que le decimos a Angular que las renderice solo en el navegador.
  {
    path: 'admin/workers/:id/edit',
    renderMode: RenderMode.Client
  },
  {
    path: 'admin/locations/:id/edit',
    renderMode: RenderMode.Client
  },
  {
    path: 'admin/reports/detailed/:workerId',
    renderMode: RenderMode.Client
  },
  {
    path: 'worker/reports/detailed',
    renderMode: RenderMode.Client
  },
  {
    path: 'complete-registration',
    renderMode: RenderMode.Client
  },
  {
    path: 'reset-password',
    renderMode: RenderMode.Client
  },
  // Scan signs: the token is not known at build time
  { path: 's/:token', renderMode: RenderMode.Client },
  { path: 'admin/attention', renderMode: RenderMode.Client },
  // Platform panel: never rendered ahead of time
  { path: 'platform', renderMode: RenderMode.Client },
  { path: 'platform/**', renderMode: RenderMode.Client },
  // W-2 payroll: everything here depends on the signed-in user's data
  { path: 'admin/workers/:id/w4', renderMode: RenderMode.Client },
  { path: 'admin/reports/year-end', renderMode: RenderMode.Client },
  { path: 'admin/payroll', renderMode: RenderMode.Client },
  { path: 'admin/payroll/history', renderMode: RenderMode.Client },
  { path: 'admin/payroll/forms', renderMode: RenderMode.Client },
  { path: 'admin/payroll/settings', renderMode: RenderMode.Client },
  { path: 'worker/paystubs', renderMode: RenderMode.Client },
  { path: 'worker/w4', renderMode: RenderMode.Client },

  // --- RESTO DE RUTAS (Prerenderizado) ---
  // Para todo lo demás, usamos Prerender (SSG) por defecto para máxima velocidad.
  {
    path: '**',
    renderMode: RenderMode.Prerender
  }
];
