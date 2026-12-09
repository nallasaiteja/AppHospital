# Stage 1: Build Spring Boot Fat JAR with JDK 21
FROM gradle:8.12-jdk21-alpine AS builder
WORKDIR /app
COPY build.gradle.kts settings.gradle.kts ./
COPY src ./src
RUN gradle bootJar --no-daemon

# Stage 2: Minimal hardened JRE 21 runtime for AWS ECS Fargate
FROM eclipse-temurin:21-jre-alpine
WORKDIR /app
RUN addgroup -S merugu && adduser -S merugu -G merugu
COPY --from=builder /app/build/libs/*.jar app.jar
USER merugu
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --retries=3 CMD wget -qO- http://localhost:8080/api/v1/health || exit 1
ENTRYPOINT ["java", "-XX:MaxRAMPercentage=75.0", "-jar", "app.jar"]
