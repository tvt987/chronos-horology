using System.Runtime.InteropServices;
using Chronos.Domain.Models;
using Chronos.Domain.Services;
using Chronos.VaultApi.Services;

var builder = WebApplication.CreateBuilder(args);

var hmacSecret =
    builder.Configuration["Chronos:HmacSecret"]
    ?? Environment.GetEnvironmentVariable("CHRONOS_HMAC_SECRET")
    ?? "CHRONOS-GENEVE-VAULT-DEV-KEY-2026-SHA256-MASTER";

builder.Services.AddSingleton<IBespokeValuationEngine, BespokeValuationEngine>();
builder.Services.AddSingleton<ICoscTimegrapherEngine, CoscTimegrapherEngine>();
builder.Services.AddSingleton<IIsochronismPhysicsEngine, IsochronismPhysicsEngine>();
builder.Services.AddSingleton<IAuctionProvenanceEngine, AuctionProvenanceEngine>();
builder.Services.AddSingleton<IPassportVaultLedger, InMemoryPassportVaultLedger>();
builder.Services.AddSingleton<IPassportCryptoService>(sp =>
    new PassportCryptoService(
        hmacSecret,
        sp.GetRequiredService<IBespokeValuationEngine>(),
        sp.GetRequiredService<ICoscTimegrapherEngine>()
    ));

builder.Services.AddCors(options =>
{
    options.AddPolicy("ChronosSalonPolicy", policy =>
    {
        policy
            .WithOrigins(
                "http://localhost:5173",
                "http://localhost:4381",
                "http://localhost:8080",
                "https://tvt987.github.io"
            )
            .AllowAnyHeader()
            .AllowAnyMethod();
    });
});

var app = builder.Build();

app.UseCors("ChronosSalonPolicy");

// Security hardening headers on every API response
app.Use(async (context, next) =>
{
    context.Response.Headers["X-Content-Type-Options"] = "nosniff";
    context.Response.Headers["X-Frame-Options"] = "DENY";
    context.Response.Headers["Referrer-Policy"] = "strict-origin-when-cross-origin";
    await next();
});

app.MapGet("/health", (IPassportVaultLedger ledger) =>
    Results.Ok(new
    {
        status = "healthy",
        service = "chronos-vault-api",
        version = "3.0.0",
        runtime = RuntimeInformation.FrameworkDescription,
        issuedPassports = ledger.Count,
        timestampUtc = DateTimeOffset.UtcNow,
    }))
    .WithName("GetHealth");

app.MapPost("/api/v1/commissions/quote", (
    CommissionQuoteRequest request,
    IBespokeValuationEngine valuationEngine) =>
{
    try
    {
        var quote = valuationEngine.ComputeQuote(request);
        return Results.Ok(quote);
    }
    catch (ArgumentException ex)
    {
        return Results.BadRequest(new { error = "VALIDATION_ERROR", message = ex.Message });
    }
})
    .WithName("CreateCommissionQuote");

app.MapPost("/api/v1/passports/issue", (
    PassportIssueRequest request,
    IPassportCryptoService cryptoService,
    IPassportVaultLedger ledger) =>
{
    try
    {
        var passport = cryptoService.IssuePassport(request);
        ledger.Record(passport);
        return Results.Created($"/api/v1/passports/{passport.SerialNumber}", passport);
    }
    catch (ArgumentException ex)
    {
        return Results.BadRequest(new { error = "VALIDATION_ERROR", message = ex.Message });
    }
})
    .WithName("IssueAuthenticityPassport");

app.MapPost("/api/v1/passports/verify", (
    PassportVerifyRequest request,
    IPassportCryptoService cryptoService,
    IPassportVaultLedger ledger) =>
{
    var recorded = ledger.ContainsSerial(request.SerialNumber);
    var verification = cryptoService.VerifyPassport(request, recorded);
    return Results.Ok(verification);
})
    .WithName("VerifyAuthenticityPassport");

app.MapPost("/api/v1/lab/timegrapher", (
    TimegrapherLabRequest request,
    ICoscTimegrapherEngine timegrapherEngine) =>
{
    try
    {
        var reading = timegrapherEngine.EvaluateTimegrapher(request);
        return Results.Ok(reading);
    }
    catch (ArgumentException ex)
    {
        return Results.BadRequest(new { error = "VALIDATION_ERROR", message = ex.Message });
    }
})
    .WithName("EvaluateTimegrapherLab");

app.MapPost("/api/v1/horology/isochronism", (
    IsochronismLabRequest request,
    IIsochronismPhysicsEngine isochronismEngine) =>
{
    try
    {
        var report = isochronismEngine.Evaluate(request);
        return Results.Ok(report);
    }
    catch (ArgumentException ex)
    {
        return Results.BadRequest(new { error = "VALIDATION_ERROR", message = ex.Message });
    }
})
    .WithName("EvaluateIsochronismLab");

app.MapPost("/api/v1/vault/provenance-valuation", (
    ProvenanceValuationRequest request,
    IAuctionProvenanceEngine provenanceEngine,
    IPassportCryptoService cryptoService,
    IPassportVaultLedger ledger) =>
{
    try
    {
        PassportVerifyResponse? passportVerification = null;
        if (request.Passport is not null)
        {
            var recorded = ledger.ContainsSerial(request.Passport.SerialNumber);
            passportVerification = cryptoService.VerifyPassport(request.Passport, recorded);
        }

        var valuation = provenanceEngine.Evaluate(request, passportVerification);
        return Results.Ok(valuation);
    }
    catch (ArgumentException ex)
    {
        return Results.BadRequest(new { error = "VALIDATION_ERROR", message = ex.Message });
    }
})
    .WithName("EvaluateProvenanceValuation");

app.Run();

public partial class Program;
