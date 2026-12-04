import { Component, OnInit, PLATFORM_ID, inject, signal } from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { ActivatedRoute, NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs/operators';
import { AuthService } from '../../core/services/auth';
import { ProfileService } from '../../core/services/profile';
import { BreadcrumbComponent, BreadcrumbItem } from '../../shared/breadcrumb/breadcrumb'; 

@Component({
  selector: 'app-main-layout',
  standalone: true,
  // ASEGÚRATE DE QUE ESTE ARRAY DE IMPORTS ESTÉ COMPLETO
  imports: [
    CommonModule, 
    RouterOutlet, 
    RouterLink, 
    RouterLinkActive, 
    BreadcrumbComponent
  ],
  templateUrl: './main-layout.html',
  styleUrl: './main-layout.css'
})
export class MainLayoutComponent implements OnInit {
  // Inyectamos los servicios directamente en las propiedades
  private authService = inject(AuthService);
  private router = inject(Router);
  private activatedRoute = inject(ActivatedRoute);
  private profileService = inject(ProfileService);
  private platformId = inject(PLATFORM_ID);
  isTermsModalOpen = signal(false); // Nueva señal para el modal
  public mobileMenuOpen = signal(false);
  public userRole = this.authService.userRole;
  public viewAs = this.authService.viewAs;
  public breadcrumbs = signal<BreadcrumbItem[]>([]);
  // W-2 employees get a "Pay Stubs" link; 1099 contractors do not have pay stubs
  public isW2Employee = signal(false);

  constructor() {}

  ngOnInit(): void {
    if (isPlatformBrowser(this.platformId) && this.userRole() === 'ROLE_TRABAJADOR') {
      this.profileService.getProfile().subscribe({
        next: profile => this.isW2Employee.set(profile.workerType === 'EMPLOYEE_W2'),
        error: () => this.isW2Employee.set(false)
      });
    }

    this.router.events.pipe(
      filter(event => event instanceof NavigationEnd)
    ).subscribe(() => {
      this.breadcrumbs.set(this.createBreadcrumbs(this.activatedRoute.root));
      this.mobileMenuOpen.set(false);
    });
  }

  /** True on every page of the Reports section, so its link in the navigation stays lit. */
  inReports(): boolean {
    return this.router.url.startsWith('/admin/reports');
  }

  toggleMobileMenu(): void {
    this.mobileMenuOpen.update(value => !value);
  }

  closeMobileMenu(): void {
    this.mobileMenuOpen.set(false);
  }

  /** Moves keyboard focus past the navigation. A plain "#app-main" link would resolve against
   *  the base href and load the home page instead. */
  skipToContent(event: Event, main: HTMLElement): void {
    event.preventDefault();
    main.focus();
  }

  logout(): void {
    this.closeMobileMenu();
    this.authService.logout();
  }

  exitViewAs(): void {
    this.closeMobileMenu();
    this.authService.exitViewAs();
  }

  private createBreadcrumbs(route: ActivatedRoute, url: string = '', crumbs: BreadcrumbItem[] = []): BreadcrumbItem[] {
    const children: ActivatedRoute[] = route.children;
    if (children.length === 0) {
      return crumbs;
    }

    for (const child of children) {
      const routeURL: string = child.snapshot.url.map(segment => segment.path).join('/');
      if (routeURL !== '') {
        url += `/${routeURL}`;
      }

      if (child.snapshot.data['breadcrumb']) {
        crumbs.push({ label: child.snapshot.data['breadcrumb'], url: url });
      }
      return this.createBreadcrumbs(child, url, crumbs);
    }
    return crumbs;
  }
}
