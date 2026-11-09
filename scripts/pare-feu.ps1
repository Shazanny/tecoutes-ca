# Ouvre le pare-feu Windows pour que les autres PC du réseau rejoignent la partie.
# À lancer UNE fois, dans un PowerShell ouvert « en tant qu'administrateur » :
#   npm run pare-feu
# (ou : powershell -ExecutionPolicy Bypass -File scripts\pare-feu.ps1)
#
# Ce que fait le script :
#   1. Si ton réseau est en « Public », propose de le passer en « Privé »
#      (Windows bloque Node.js sur les réseaux publics, même avec une règle ouverte).
#   2. Ajoute deux règles entrantes, limitées aux réseaux Privé et Domaine :
#      TCP 4747 (le jeu) et UDP 5353 (le nom quiecoute.local).

param([int]$Port = 4747)

$admin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
if (-not $admin) {
  Write-Host "Ce script doit être lancé dans un PowerShell administrateur." -ForegroundColor Red
  Write-Host "Clic droit sur PowerShell > Exécuter en tant qu'administrateur, puis : npm run pare-feu"
  exit 1
}

Write-Host "`nRéseaux actuels :"
Get-NetConnectionProfile | Format-Table InterfaceAlias, Name, NetworkCategory -AutoSize

foreach ($p in Get-NetConnectionProfile | Where-Object { $_.NetworkCategory -eq 'Public' }) {
  $answer = Read-Host "Le réseau '$($p.Name)' ($($p.InterfaceAlias)) est en Public. Le passer en Privé ? (o/n)"
  if ($answer -match '^[oOyY]') {
    Set-NetConnectionProfile -InterfaceIndex $p.InterfaceIndex -NetworkCategory Private
    Write-Host "  -> '$($p.Name)' est maintenant Privé." -ForegroundColor Green
  }
}

$rules = @(
  @{ Name = "Qui ecoute ca - jeu (TCP $Port)"; Protocol = "TCP"; Port = $Port },
  @{ Name = "Qui ecoute ca - quiecoute.local (UDP 5353)"; Protocol = "UDP"; Port = 5353 }
)
foreach ($r in $rules) {
  Get-NetFirewallRule -DisplayName $r.Name -ErrorAction SilentlyContinue | Remove-NetFirewallRule
  New-NetFirewallRule -DisplayName $r.Name -Direction Inbound -Action Allow -Protocol $r.Protocol -LocalPort $r.Port -Profile Private, Domain | Out-Null
  Write-Host "Règle ajoutée : $($r.Name)" -ForegroundColor Green
}

Write-Host "`nC'est bon. Relance « npm run dev » si le jeu tournait déjà."
Write-Host "Pour retirer les règles plus tard : Get-NetFirewallRule -DisplayName 'Qui ecoute ca*' | Remove-NetFirewallRule`n"
