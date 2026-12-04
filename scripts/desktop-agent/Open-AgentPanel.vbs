Option Explicit
Dim sh, fs, root, f, pwsh, path, cmd
Set sh=CreateObject("WScript.Shell")
Set fs=CreateObject("Scripting.FileSystemObject")
root=fs.GetParentFolderName(WScript.ScriptFullName)
Set f=fs.OpenTextFile(fs.BuildPath(root,"pwsh-path.txt"),1)
pwsh=Trim(f.ReadLine)
f.Close
If Not fs.FileExists(pwsh) Then
 pwsh=fs.BuildPath(sh.ExpandEnvironmentStrings("%ProgramFiles%"),"PowerShell\7\pwsh.exe")
End If
If Not fs.FileExists(pwsh) Then
 MsgBox "PowerShell 7 tidak ditemukan. Hubungi admin PC untuk memulihkan instalasi.",48,"SIG Activa Desktop Agent"
 WScript.Quit 1
End If
path=fs.BuildPath(root,"AgentControlPanel.ps1")
cmd=Chr(34)&pwsh&Chr(34)&" -NoLogo -NoProfile -STA -File "&Chr(34)&path&Chr(34)
Set f=fs.CreateTextFile(fs.BuildPath(root,"show-panel.signal"),True)
f.WriteLine "show"
f.Close
sh.Run cmd,0,False
