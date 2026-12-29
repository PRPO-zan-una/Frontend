import { Component, inject, signal } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { DatePipe, DecimalPipe } from '@angular/common';
import { firstValueFrom } from 'rxjs';

const DELA = Object.entries({
  oljeVMotorju: 'Olje v motorju', oljeVMenjalniku: 'Olje v menjalniku', zavornaTekocina: 'Zavorna tekočina',
  filterOlja: 'Filter olja', filterZrakaMotorja: 'Zračni filter', filterGoriva: 'Filter goriva',
  filterZrakaKabine: 'Filter kabine', svecke: 'Svečke', zavoreSpredaj: 'Zavore spredaj', zavoreZadaj: 'Zavore zadaj',
  zobatiJermen: 'Zobati jermen', klinastiJermen: 'Klinasti jermen', tekocinaZaStekla: 'Tekočina za stekla',
  hladilnaTekocina: 'Hladilna tekočina',
});
const dan = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
type Tab = 'voznje' | 'servis' | 'obvestila';

@Component({ selector: 'app-root', imports: [FormsModule, DatePipe, DecimalPipe], templateUrl: './app.html' })
export class App {
  private http = inject(HttpClient);
  dela = DELA;
  user = signal<any>(JSON.parse(sessionStorage.getItem('user') ?? 'null'));
  cars = signal<any[]>([]);
  car = signal<any>(null);
  tab = signal<Tab>('voznje');
  stats = signal<any>(null);
  services = signal<any[]>([]);
  status = signal<any>(null);
  notices = signal<any[]>([]);
  message = signal('');
  busy = signal(false);
  register = signal(false);

  auth: any = {};
  carForm: any = {};
  drive: any = {};
  service: any = this.newService();
  from = dan(new Date(Date.now() - 30 * 864e5));
  to = dan(new Date());

  constructor() {
    if (this.user()) this.run(() => this.loadCars());
  }

  private get base() { return `/api/v1/uporabnik/${this.user().id}`; }
  private get carUrl() { return `${this.base}/avto/${this.car().id}`; }
  private get<T = any>(url: string) { return firstValueFrom(this.http.get<T>(url)); }
  private post<T = any>(url: string, body: unknown) { return firstValueFrom(this.http.post<T>(url, body)); }
  private remove(url: string) { return firstValueFrom(this.http.delete(url)); }
  private newService(): any {
    return { opravljenDne: dan(new Date()), ...Object.fromEntries(DELA.map(([k]) => [k, false])) };
  }

  /** Vse akcije gredo skozi to metodo: prepreči dvojni klik in pokaže napako. */
  async run(action: () => Promise<unknown>) {
    this.busy.set(true);
    this.message.set('');
    try {
      await action();
    } catch (e) {
      const err = e as HttpErrorResponse;
      this.message.set(err.error?.sporocilo ?? err.error?.message ?? `Zahteva ni uspela (${err.status}).`);
    } finally {
      this.busy.set(false);
    }
  }

  signIn() {
    this.run(async () => {
      const { ime, email, geslo } = this.auth;
      if (this.register()) await this.post('/api/v1/uporabnik', { ime, email, geslo });
      const user = (await this.post('/api/v1/prijava', { email, geslo })).uporabnik;
      sessionStorage.setItem('user', JSON.stringify(user));
      this.user.set(user);
      this.auth = {};
      await this.loadCars();
    });
  }

  signOut() {
    sessionStorage.removeItem('user');
    location.reload();
  }

  private async loadCars(selectId?: string) {
    const cars = await this.get<any[]>(`${this.base}/avto`);
    this.cars.set(cars);
    const next = cars.find(c => c.id === selectId) ?? cars[0];
    if (next) await this.select(next);
    else this.newCar();
  }

  newCar() {
    this.car.set(null);
    this.carForm = {};
  }

  async select(car: any) {
    this.car.set(car);
    this.carForm = { ...car };
    this.stats.set(null);
    this.services.set([]);
    this.status.set(null);
    await this.refresh();
  }

  show(tab: Tab) {
    this.tab.set(tab);
    this.run(() => this.refresh());
  }

  async refresh() {
    if (this.tab() === 'obvestila') {
      this.notices.set(await this.get(`${this.base}/obvestila`));
    } else if (this.tab() === 'voznje') {
      this.stats.set(await this.get(`${this.carUrl}/voznje?od=${this.from}&do=${this.to}`));
    } else {
      this.services.set(await this.get(`${this.carUrl}/servis`));
      // status brez vpisanega servisa vrne 404, zato ga takrat ne zahtevamo
      this.status.set(this.services().length ? await this.get(`${this.carUrl}/servis/status`) : null);
    }
  }

  saveCar() {
    this.run(async () => {
      const id = this.carForm.id;
      const saved: any = id
        ? await firstValueFrom(this.http.put(`${this.base}/avto/${id}`, this.carForm))
        : await this.post(`${this.base}/avto`, this.carForm);
      await this.loadCars(saved.id);
    });
  }

  deleteCar() {
    if (!confirm('Izbrišem ta avto?')) return;
    this.run(async () => {
      await this.remove(this.carUrl);
      await this.loadCars();
    });
  }

  addDrive() {
    this.run(async () => {
      const d = this.drive;
      await this.post(`${this.carUrl}/voznje`, {
        prevozena_razdalja: Math.round(d.km * 1000),
        povprecna_hitrost: d.hitrost,
        povprecna_poraba: d.poraba,
        zacetek_voznje: new Date(d.zacetek).toISOString(),
        konec_voznje: new Date(d.konec).toISOString(),
      });
      this.drive = {};
      await this.refresh();
    });
  }

  addService() {
    this.run(async () => {
      const body = Object.fromEntries(Object.entries(this.service).filter(([, v]) => v !== '' && v !== null));
      await this.post(`${this.carUrl}/servis`, body);
      this.service = this.newService();
      await this.refresh();
    });
  }

  deleteService(id: string) {
    if (!confirm('Izbrišem ta servisni zapis?')) return;
    this.run(async () => {
      await this.remove(`${this.carUrl}/servis/${id}`);
      await this.refresh();
    });
  }

  sendReport() {
    this.run(async () => {
      await this.post(`${this.carUrl}/porocilo/tedensko`, null);
      await this.refresh();
      this.message.set('Tedensko poročilo je poslano.');
    });
  }
}
