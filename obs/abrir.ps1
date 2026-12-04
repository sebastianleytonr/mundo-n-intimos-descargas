param([switch]$Configurar)

$ErrorActionPreference = 'Stop'

function Test-ObsBrowser([string]$Path) {
    return ($Path -match '^(?:[a-z]:\\|\\\\)' -and [IO.File]::Exists($Path) -and
        [IO.Path]::GetFileName($Path) -in @('chrome.exe', 'msedge.exe'))
}

function Test-ObsScene([string]$Path) {
    return ($Path -match '^(?:[a-z]:\\|\\\\)' -and [IO.File]::Exists($Path) -and
        [IO.Path]::GetFileName($Path) -eq 'index.html')
}

function Find-ObsBrowser {
    foreach ($relative in @('Google\Chrome\Application\chrome.exe', 'Microsoft\Edge\Application\msedge.exe')) {
        $name = [IO.Path]::GetFileName($relative)
        foreach ($hive in @('HKEY_CURRENT_USER', 'HKEY_LOCAL_MACHINE')) {
            $key = "$hive\Software\Microsoft\Windows\CurrentVersion\App Paths\$name"
            $candidate = [Microsoft.Win32.Registry]::GetValue($key, '', $null)
            if (Test-ObsBrowser $candidate) { return $candidate }
        }
        foreach ($base in @($env:ProgramFiles, ${env:ProgramFiles(x86)}, $env:LOCALAPPDATA)) {
            if ($base) {
                $candidate = [IO.Path]::Combine($base, $relative)
                if (Test-ObsBrowser $candidate) { return $candidate }
            }
        }
    }
}

function Get-ObsSettingsPath([string]$Folder) {
    # Dos copias de la escena pueden apuntar a archivos distintos en el mismo equipo.
    $sha = [Security.Cryptography.SHA256]::Create()
    try {
        $bytes = [Text.Encoding]::UTF8.GetBytes($Folder.ToUpperInvariant())
        $key = [BitConverter]::ToString($sha.ComputeHash($bytes)).Replace('-', '')
        return [IO.Path]::Combine($env:LOCALAPPDATA, 'MundoNIntimos-OBS', $key, 'rutas.json')
    } finally {
        $sha.Dispose()
    }
}

function Save-ObsSettings($Selection, [string]$Path) {
    $folder = [IO.Path]::GetDirectoryName($Path)
    [void][IO.Directory]::CreateDirectory($folder)
    $temporary = [IO.Path]::Combine($folder, [IO.Path]::GetRandomFileName())
    try {
        [IO.File]::WriteAllText($temporary, ($Selection | ConvertTo-Json))
        if ([IO.File]::Exists($Path)) {
            [IO.File]::Replace($temporary, $Path, [System.Management.Automation.Language.NullString]::Value)
        } else {
            [IO.File]::Move($temporary, $Path)
        }
    } finally {
        [IO.File]::Delete($temporary)
    }
}

function Get-ObsFileUrl([string]$Path) {
    # Codificar cada nombre una sola vez, incluidos los signos % literales.
    $parts = [IO.Path]::GetFullPath($Path) -split '\\'
    if ($Path.StartsWith('\\')) {
        $prefix = 'file://' + $parts[2] + '/'
        $start = 3
    } else {
        $prefix = 'file:///' + $parts[0] + '/'
        $start = 1
    }
    $segments = foreach ($part in $parts[$start..($parts.Length - 1)]) {
        [Uri]::EscapeDataString($part)
    }
    return $prefix + ($segments -join '/')
}

function Open-ObsScene([string]$BrowserPath, [string]$ScenePath) {
    $profileName = if ([IO.Path]::GetFileName($BrowserPath) -eq 'msedge.exe') {
        'MundoNIntimos-OBS-Edge'
    } else {
        'MundoNIntimos-OBS-Chrome'
    }
    $profile = [IO.Path]::Combine($env:LOCALAPPDATA, $profileName)
    $start = [Diagnostics.ProcessStartInfo]::new()
    $start.FileName = $BrowserPath
    $start.WorkingDirectory = [IO.Path]::GetDirectoryName($BrowserPath)
    $start.UseShellExecute = $false
    $start.Arguments = @(
        ('--user-data-dir="{0}"' -f $profile)
        '--no-first-run --no-default-browser-check'
        '--disable-backgrounding-occluded-windows --disable-background-timer-throttling'
        '--disable-renderer-backgrounding --disable-features=CalculateNativeWinOcclusion'
        ('--app="{0}"' -f (Get-ObsFileUrl $ScenePath))
    ) -join ' '
    [Diagnostics.Process]::Start($start).Dispose()
}

try {
    $folder = [IO.Path]::GetDirectoryName($PSScriptRoot)
    $settings = Get-ObsSettingsPath $folder
    $selection = $null
    $message = ''
    if ([IO.File]::Exists($settings)) {
        $json = [IO.File]::ReadAllText($settings)
        try { $selection = ConvertFrom-Json -InputObject $json } catch { $selection = $null }
        if (-not (Test-ObsBrowser $selection.BrowserPath) -or -not (Test-ObsScene $selection.ScenePath)) {
            $message = 'Revisá las rutas guardadas. Elegí los archivos que querés usar para abrir la escena.'
        }
    }

    if ($Configurar -or -not $selection -or $message) {
        . ([IO.Path]::Combine($PSScriptRoot, 'configuracion.ps1'))
        $browser = $selection.BrowserPath
        if (-not (Test-ObsBrowser $browser)) { $browser = Find-ObsBrowser }
        $scene = $selection.ScenePath
        if (-not (Test-ObsScene $scene)) {
            $scene = [IO.Path]::Combine($folder, 'index.html')
            if (-not (Test-ObsScene $scene)) { $scene = '' }
        }
        $selection = Show-ObsConfiguration -BrowserPath $browser -ScenePath $scene -Message $message
        if (-not $selection) { return }
        Save-ObsSettings $selection $settings
    }

    Open-ObsScene $selection.BrowserPath $selection.ScenePath
} catch {
    Add-Type -AssemblyName System.Windows.Forms
    $message = "No se pudo abrir la escena para OBS. Podés revisar los archivos con Configurar OBS.vbs.`r`n`r`n" + $_.Exception.Message
    [void][System.Windows.Forms.MessageBox]::Show($message, 'Mundo N · OBS', 'OK', 'Warning')
    exit 1
}
