function Show-ObsConfiguration {
    param([string]$BrowserPath, [string]$ScenePath, [string]$Message)

    Add-Type -AssemblyName System.Windows.Forms
    [System.Windows.Forms.Application]::EnableVisualStyles()
    $form = [System.Windows.Forms.Form]::new()
    try {
        $form.Text = 'Mundo N Íntimos · Configurar para OBS'
        $form.Font = [System.Drawing.SystemFonts]::MessageBoxFont
        $form.AutoScaleMode = 'Font'
        $form.AutoSize = $true
        $form.AutoSizeMode = 'GrowAndShrink'
        $form.FormBorderStyle = 'FixedDialog'
        $form.StartPosition = 'CenterScreen'
        $form.MaximizeBox = $false
        $form.MinimizeBox = $false

        $table = [System.Windows.Forms.TableLayoutPanel]::new()
        $table.AutoSize = $true
        $table.Padding = [System.Windows.Forms.Padding]::new(14)
        $table.ColumnCount = 2
        [void]$table.ColumnStyles.Add([System.Windows.Forms.ColumnStyle]::new('Absolute', 410))
        [void]$table.ColumnStyles.Add([System.Windows.Forms.ColumnStyle]::new('AutoSize'))
        $form.Controls.Add($table)

        $notice = [System.Windows.Forms.Label]::new()
        $notice.AutoSize = $true
        $notice.MaximumSize = [System.Drawing.Size]::new(480, 0)
        $notice.Margin = [System.Windows.Forms.Padding]::new(3, 3, 3, 10)
        $notice.Text = if ($Message) { $Message } else { 'Elegí los archivos que querés usar en esta computadora.' }
        $table.Controls.Add($notice, 0, 0)
        $table.SetColumnSpan($notice, 2)

        $browserBox = [System.Windows.Forms.TextBox]::new()
        $sceneBox = [System.Windows.Forms.TextBox]::new()
        $fields = @(
            @{ Label = 'Navegador (Chrome o Edge)'; Box = $browserBox; Path = $BrowserPath
               Title = 'Elegí chrome.exe o msedge.exe'; Filter = 'Chrome o Edge|chrome.exe;msedge.exe'
               Folder = [Environment]::GetFolderPath('ProgramFiles') },
            @{ Label = 'Archivo de la escena'; Box = $sceneBox; Path = $ScenePath
               Title = 'Elegí el index.html de la escena'; Filter = 'Escena (index.html)|index.html'
               Folder = [System.IO.Path]::GetDirectoryName($PSScriptRoot) }
        )
        $row = 1
        foreach ($field in $fields) {
            $label = [System.Windows.Forms.Label]::new()
            $label.Text = $field.Label
            $label.AutoSize = $true
            $label.Margin = [System.Windows.Forms.Padding]::new(3, 7, 3, 0)
            $table.Controls.Add($label, 0, $row)
            $table.SetColumnSpan($label, 2)

            $field.Box.AccessibleName = $field.Label
            $field.Box.Text = $field.Path
            $field.Box.ReadOnly = $true
            $field.Box.Anchor = 'Left, Right'
            $table.Controls.Add($field.Box, 0, ($row + 1))

            $browse = [System.Windows.Forms.Button]::new()
            $browse.Text = 'Elegir…'
            $browse.AccessibleName = $field.Title
            $browse.AutoSize = $true
            $browse.Tag = $field
            $browse.Add_Click({
                param($button, $eventArgs)
                $item = $button.Tag
                $dialog = [System.Windows.Forms.OpenFileDialog]::new()
                try {
                    $dialog.Title = $item.Title
                    $dialog.Filter = $item.Filter
                    $dialog.RestoreDirectory = $true
                    $dialog.InitialDirectory = $item.Folder
                    if ([System.IO.File]::Exists($item.Box.Text)) {
                        $dialog.InitialDirectory = [System.IO.Path]::GetDirectoryName($item.Box.Text)
                        $dialog.FileName = [System.IO.Path]::GetFileName($item.Box.Text)
                    }
                    if ($dialog.ShowDialog($button.FindForm()) -eq 'OK') {
                        $item.Box.Text = $dialog.FileName
                    }
                } finally {
                    $dialog.Dispose()
                }
            })
            $table.Controls.Add($browse, 1, ($row + 1))
            $row += 2
        }

        $buttons = [System.Windows.Forms.FlowLayoutPanel]::new()
        $buttons.AutoSize = $true
        $buttons.WrapContents = $false
        $buttons.Anchor = 'Right'
        $buttons.Margin = [System.Windows.Forms.Padding]::new(0, 12, 0, 0)
        $table.Controls.Add($buttons, 0, $row)
        $table.SetColumnSpan($buttons, 2)

        $open = [System.Windows.Forms.Button]::new()
        $open.AutoSize = $true
        $open.Text = 'Guardar y abrir'
        $open.Add_Click({
            if (-not (Test-ObsBrowser $browserBox.Text)) {
                $notice.Text = 'Elegí el archivo chrome.exe de Google Chrome o msedge.exe de Microsoft Edge.'
                return
            }
            if (-not (Test-ObsScene $sceneBox.Text)) {
                $notice.Text = 'Elegí el archivo index.html de la carpeta de tu escena.'
                return
            }
            $form.DialogResult = [System.Windows.Forms.DialogResult]::OK
        })
        $cancel = [System.Windows.Forms.Button]::new()
        $cancel.AutoSize = $true
        $cancel.Text = 'Cancelar'
        $cancel.DialogResult = 'Cancel'
        $buttons.Controls.Add($open)
        $buttons.Controls.Add($cancel)
        $form.AcceptButton = $open
        $form.CancelButton = $cancel
        if ($form.ShowDialog() -eq 'OK') {
            return [pscustomobject]@{
                BrowserPath = [System.IO.Path]::GetFullPath($browserBox.Text)
                ScenePath = [System.IO.Path]::GetFullPath($sceneBox.Text)
            }
        }
        return $null
    } finally {
        $form.Dispose()
    }
}
