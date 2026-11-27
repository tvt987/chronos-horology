using System.Collections.Concurrent;
using Chronos.Domain.Models;

namespace Chronos.VaultApi.Services;

public interface IPassportVaultLedger
{
    void Record(AuthenticityPassport passport);
    bool ContainsSerial(string serialNumber);
    AuthenticityPassport? FindBySerial(string serialNumber);
    int Count { get; }
}

public sealed class InMemoryPassportVaultLedger : IPassportVaultLedger
{
    private readonly ConcurrentDictionary<string, AuthenticityPassport> _store =
        new(StringComparer.OrdinalIgnoreCase);

    public void Record(AuthenticityPassport passport)
    {
        ArgumentNullException.ThrowIfNull(passport);
        _store[passport.SerialNumber] = passport;
    }

    public bool ContainsSerial(string serialNumber) =>
        !string.IsNullOrWhiteSpace(serialNumber) && _store.ContainsKey(serialNumber.Trim());

    public AuthenticityPassport? FindBySerial(string serialNumber) =>
        string.IsNullOrWhiteSpace(serialNumber)
            ? null
            : _store.TryGetValue(serialNumber.Trim(), out var found) ? found : null;

    public int Count => _store.Count;
}
