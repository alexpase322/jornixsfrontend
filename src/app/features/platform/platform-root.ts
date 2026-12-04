import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { Meta } from '@angular/platform-browser';
import { RouterOutlet } from '@angular/router';

/** Frame of every page under /platform: keeps them out of search engines. */
@Component({
  selector: 'app-platform-root',
  standalone: true,
  imports: [RouterOutlet],
  template: '<router-outlet />',
})
export class PlatformRootComponent implements OnInit, OnDestroy {
  private meta = inject(Meta);
  private previousRobots: string | null = null;

  ngOnInit(): void {
    this.previousRobots = this.meta.getTag('name="robots"')?.content ?? null;
    this.meta.updateTag({ name: 'robots', content: 'noindex, nofollow' });
  }

  ngOnDestroy(): void {
    if (this.previousRobots) {
      this.meta.updateTag({ name: 'robots', content: this.previousRobots });
    } else {
      this.meta.removeTag('name="robots"');
    }
  }
}
