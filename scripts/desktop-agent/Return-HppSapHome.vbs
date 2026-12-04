Option Explicit
Dim env,g,a,c,s,info,tx,cmd
Set env=CreateObject("WScript.Shell").Environment("PROCESS")
On Error Resume Next
Err.Clear
Set g=GetObject("SAPGUI")
If Err.Number<>0 Then WScript.Quit 10
Set a=g.GetScriptingEngine
If Err.Number<>0 Or a.Children.Count<>1 Then WScript.Quit 11
Set c=a.Children(0)
If Err.Number<>0 Or c.Children.Count<>1 Then WScript.Quit 12
Set s=c.Children(0)
If Err.Number<>0 Or s.Busy Or s.Children.Count<>1 Then WScript.Quit 13
Set info=s.Info
If UCase(info.SystemName)<>UCase(env("SIG_RETURN_SYSTEM")) Or CStr(info.Client)<>env("SIG_RETURN_CLIENT") Or UCase(info.User)<>UCase(env("SIG_RETURN_USER")) Or Len(info.User)=0 Then WScript.Quit 14
If Err.Number<>0 Then WScript.Quit 14
tx=UCase(info.Transaction)
If tx="SESSION_MANAGER" Or tx="SMEN" Then WScript.Quit 0
If tx<>"CKM3N" And tx<>"COOIS" Then WScript.Quit 15
Set cmd=s.FindById("wnd[0]/tbar[0]/okcd",False)
If Err.Number<>0 Or cmd Is Nothing Then WScript.Quit 16
If Len(Trim(cmd.Text))>0 Then WScript.Quit 17
cmd.Text="/n"
s.FindById("wnd[0]").SendVKey 0
If Err.Number<>0 Then WScript.Quit 18
tx=UCase(info.Transaction)
If Err.Number<>0 Or (tx<>"SESSION_MANAGER" And tx<>"SMEN") Then WScript.Quit 19
