# ISHE dosya arama — Windows'un kendi arama dizinini (indeksini) kullanır.
# Windows Arama servisi açıksa tüm disklerden saniyeler içinde bulur.
# Kullanım: powershell -File win-search.ps1 -Query "parça"
param([string]$Query)
$ErrorActionPreference = 'Stop'
$q = $Query -replace "'", "''"
foreach ($col in @('System.NativeFilePath', 'System.ParsingPath', 'System.ItemPathDisplay')) {
  try {
    $conn = New-Object System.Data.OleDb.OleDbConnection("Provider=Search.CollatorDSO.1;Extended Properties='Application=Windows'")
    $conn.Open()
    $cmd = $conn.CreateCommand()
    $cmd.CommandText = "SELECT TOP 80 $col, System.ItemTypeText FROM SYSTEMINDEX WHERE System.FileName LIKE '%$q%'"
    $rd = $cmd.ExecuteReader()
    while ($rd.Read()) {
      $p = $rd.GetValue(0)
      $t = $rd.GetValue(1)
      $flag = if ($t -match 'Folder') { 'D' } else { 'F' }
      Write-Output ("$p|$flag")
    }
    $conn.Close()
    exit 0
  } catch {
    try { $conn.Close() } catch {}
  }
}
exit 1
