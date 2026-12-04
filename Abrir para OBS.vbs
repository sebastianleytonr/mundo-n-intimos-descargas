Option Explicit

Dim files, folder, launcher, powershell, arguments
Set files = CreateObject("Scripting.FileSystemObject")
folder = files.GetParentFolderName(WScript.ScriptFullName)
launcher = files.BuildPath(folder, "obs\abrir.ps1")
If Not files.FileExists(launcher) Then
  MsgBox "Falta obs\abrir.ps1. Extrae la carpeta completa del ZIP para abrir la escena.", vbExclamation, "Mundo N - OBS"
  WScript.Quit 1
End If

powershell = files.BuildPath(files.GetSpecialFolder(1), "WindowsPowerShell\v1.0\powershell.exe")
' Ocultar solo la consola. SW_HIDE en ShellExecute tambien oculta el primer formulario.
arguments = "-NoLogo -NoProfile -STA -WindowStyle Hidden -ExecutionPolicy Bypass -File """ & launcher & """"
If WScript.Arguments.Named.Exists("configurar") Then arguments = arguments & " -Configurar"
On Error Resume Next
CreateObject("Shell.Application").ShellExecute powershell, arguments, folder, "open", 1
If Err.Number <> 0 Then
  MsgBox "No se pudo iniciar el lanzador de Windows. Podes abrir index.html con Chrome o Edge.", vbExclamation, "Mundo N - OBS"
  WScript.Quit 1
End If
