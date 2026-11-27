# ==============================================================================
# Stage 1: Restore, Test & Publish .NET 10 Chronos.VaultApi
# ==============================================================================
FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src

COPY backend/Chronos.Vault.sln ./backend/
COPY backend/src/Chronos.Domain/Chronos.Domain.csproj ./backend/src/Chronos.Domain/
COPY backend/src/Chronos.VaultApi/Chronos.VaultApi.csproj ./backend/src/Chronos.VaultApi/
COPY backend/tests/Chronos.VaultApi.Tests/Chronos.VaultApi.Tests.csproj ./backend/tests/Chronos.VaultApi.Tests/

RUN dotnet restore ./backend/Chronos.Vault.sln

COPY backend ./backend

RUN dotnet test ./backend/Chronos.Vault.sln --configuration Release --no-restore
RUN dotnet publish ./backend/src/Chronos.VaultApi/Chronos.VaultApi.csproj \
    --configuration Release \
    --no-restore \
    -o /app/publish

# ==============================================================================
# Stage 2: Minimal Non-Root ASP.NET Core 10 Runtime
# ==============================================================================
FROM mcr.microsoft.com/dotnet/aspnet:10.0 AS runtime
WORKDIR /app

ENV ASPNETCORE_URLS=http://+:8080 \
    DOTNET_EnableDiagnostics=0

COPY --from=build /app/publish ./

USER $APP_UID
EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD curl -fsS http://127.0.0.1:8080/health || exit 1

ENTRYPOINT ["dotnet", "Chronos.VaultApi.dll"]
