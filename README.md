# ProDriver frontend

Vseh pet repozitorijev mora biti v isti mapi, s temi imeni:

    DriverPro/
      UserService/  VoznjeService/  ServisService/  ObvestilaService/
      frontend/

## Zagon vsega v Dockerju

    cd frontend
    docker compose up --build

Aplikacija: http://localhost:8080

## Razvoj brez Dockerja

Zaženi štiri storitve (`quarkus:dev`), nato `npm ci` in `npm start` (http://localhost:4200).
