import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { WorkLocation } from '../../../core/models/work-location.models';
import { WorkLocationService } from '../../../core/services/work-location'; 
import { ScanSignModalComponent } from './scan-sign-modal';

@Component({
  selector: 'app-location-list',
  standalone: true,
  imports: [CommonModule, RouterModule, ScanSignModalComponent],
  templateUrl: './location-list.html',
})
export class LocationListComponent implements OnInit {
  public locations = signal<WorkLocation[]>([]);
  // Workplace whose scan sign is open
  public signLocation = signal<WorkLocation | null>(null);

  constructor(private locationService: WorkLocationService) {}

  ngOnInit(): void {
    this.loadLocations();
  }

  loadLocations(): void {
    this.locationService.getLocations().subscribe(data => {
      this.locations.set(data);
    });
  }

  deleteLocation(id: number): void {
    if (confirm('Are you sure you want to delete this work location?')) {
      this.locationService.deleteLocation(id).subscribe(() => {
        this.loadLocations(); // Recargar la lista después de borrar
      });
    }
  }
}
