FROM maven:3.9-eclipse-temurin-25 AS build
WORKDIR /src
COPY . .
RUN --mount=type=cache,target=/root/.m2,sharing=locked mvn -B -q clean package -DskipTests

FROM eclipse-temurin:25-jre
ARG API
WORKDIR /app
COPY --from=build /src/${API}/target/quarkus-app ./
CMD ["java", "-jar", "quarkus-run.jar"]
