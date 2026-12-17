param([Parameter(Mandatory)][string]$File)
$ErrorActionPreference = 'Stop'
$sig = Get-AuthenticodeSignature -LiteralPath $File
if ($sig.Status -ne 'Valid' -or $sig.SignatureType -ne 'Authenticode' -or !$sig.TimeStamperCertificate) {
    throw "Invalid or untimestamped signature on $File ($($sig.Status))"
}
Write-Host "Verified $File signed by $($sig.SignerCertificate.Subject)"
