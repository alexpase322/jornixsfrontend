import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { PlatformSession } from '../services/platform-session';

/** Pages of the platform panel: only with an open platform session, whatever company session there is. */
export const platformGuard: CanActivateFn = (route, state) => {
  const session = inject(PlatformSession);
  const router = inject(Router);

  if (session.isOpen()) {
    return true;
  }
  session.clear();
  return router.createUrlTree(['/platform/login'], { queryParams: { next: state.url } });
};
