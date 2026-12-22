FROM node:24-alpine AS ui
WORKDIR /ui
COPY frontend/package*.json ./
RUN npm ci
COPY frontend/ .
RUN npm run build

FROM maven:3.9-eclipse-temurin-21 AS java-build
WORKDIR /app
COPY backend/ .
COPY --from=ui /ui/dist/ src/main/resources/static/
COPY docs/openapi.json src/main/resources/static/openapi.json
RUN mvn -B -ntp clean package

FROM eclipse-temurin:21-jre
WORKDIR /app
RUN groupadd --system restaurant && useradd --system --gid restaurant restaurant
COPY --from=java-build /app/target/restaurant-hub-0.8.0.jar /app/restaurant-hub.jar
USER restaurant
EXPOSE 8080
ENTRYPOINT ["java", "-jar", "/app/restaurant-hub.jar"]
