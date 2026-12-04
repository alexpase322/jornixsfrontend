import { Component } from '@angular/core';
import { UserListComponent } from '../shared/user-list';

/** The people of every company. */
@Component({
  selector: 'app-platform-users',
  standalone: true,
  imports: [UserListComponent],
  template: `
    <div class="space-y-6">
      <header class="ui-page-header !mb-0">
        <div>
          <p class="ui-eyebrow">Platform</p>
          <h1 class="ui-title">Users</h1>
          <p class="ui-subtitle">Administrators and workers of every company. Find one to help them sign in.</p>
        </div>
      </header>

      <app-user-list class="block" />
    </div>
  `,
})
export class PlatformUsersComponent {}
