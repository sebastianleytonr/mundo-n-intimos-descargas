Option Explicit

Dim files, folder, launcher
Set files = CreateObject("Scripting.FileSystemObject")
folder = files.GetParentFolderName(WScript.ScriptFullName)
launcher = files.BuildPath(folder, "Abrir para OBS.vbs")
If Not files.FileExists(launcher) Then
  MsgBox "Falta Abrir para OBS.vbs. Extrae la carpeta completa del ZIP para configurar la escena.", vbExclamation, "Mundo N - OBS"
  WScript.Quit 1
End If
CreateObject("Shell.Application").ShellExecute WScript.FullName, """" & launcher & """ /configurar", folder, "open", 1
