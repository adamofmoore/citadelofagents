' Windowless launcher for Citadel of Agents desktop shortcut (prevents console flash on Windows)
Option Explicit

Dim fso, shell, scriptDir, launchScript, fallbackNode, nodeExe, nodeCmd
Set fso = CreateObject("Scripting.FileSystemObject")
Set shell = CreateObject("WScript.Shell")

scriptDir = fso.GetParentFolderName(WScript.ScriptFullName)
launchScript = fso.BuildPath(scriptDir, "launch-app.mjs")

If Not fso.FileExists(launchScript) Then
  MsgBox "Could not find launch-app.mjs in:" & vbCrLf & scriptDir, vbCritical, "Citadel of Agents"
  WScript.Quit 1
End If

fallbackNode = ""
If WScript.Arguments.Count > 0 Then
  fallbackNode = Trim(WScript.Arguments(0))
End If

nodeExe = ResolveNodeExe(fallbackNode)
If Len(nodeExe) = 0 Then
  MsgBox "Node.js (>= 22.5) was not found." & vbCrLf & "Install Node.js or re-run install-desktop.ps1.", vbCritical, "Citadel of Agents"
  WScript.Quit 1
End If

On Error Resume Next
shell.CurrentDirectory = scriptDir
On Error GoTo 0

nodeCmd = """" & nodeExe & """ """ & launchScript & """"
shell.Run nodeCmd, 0, False

Function IsNodeExe(candidate)
  IsNodeExe = False
  If Len(candidate) = 0 Then Exit Function
  If fso.FileExists(candidate) Then
    If LCase(fso.GetFileName(candidate)) = "node.exe" Then
      IsNodeExe = True
    End If
  End If
End Function

Function StripQuotes(value)
  Dim s
  s = Trim(value)
  If Len(s) >= 2 Then
    If Left(s, 1) = """" And Right(s, 1) = """" Then
      s = Mid(s, 2, Len(s) - 2)
    End If
  End If
  StripQuotes = s
End Function

Function ResolveNodeExe(explicitPath)
  Dim pathEnv, dirs, dir, candidate, fallbacks, item

  If IsNodeExe(explicitPath) Then
    ResolveNodeExe = explicitPath
    Exit Function
  End If

  pathEnv = shell.ExpandEnvironmentStrings("%PATH%")
  If Len(pathEnv) > 0 Then
    dirs = Split(pathEnv, ";")
    For Each dir In dirs
      dir = StripQuotes(dir)
      If Len(dir) > 0 Then
        candidate = fso.BuildPath(dir, "node.exe")
        If IsNodeExe(candidate) Then
          ResolveNodeExe = candidate
          Exit Function
        End If
      End If
    Next
  End If

  fallbacks = Array( _
    "%ProgramFiles%\nodejs\node.exe", _
    "%ProgramFiles(x86)%\nodejs\node.exe", _
    "%LocalAppData%\Programs\nodejs\node.exe", _
    "%NVM_SYMLINK%\node.exe", _
    "%LocalAppData%\Volta\bin\node.exe", _
    "%USERPROFILE%\.volta\bin\node.exe", _
    "%USERPROFILE%\scoop\shims\node.exe", _
    "%APPDATA%\fnm\aliases\default\node.exe", _
    "%LOCALAPPDATA%\fnm\aliases\default\node.exe", _
    "C:\Program Files\nodejs\node.exe" _
  )

  For Each item In fallbacks
    candidate = shell.ExpandEnvironmentStrings(item)
    If IsNodeExe(candidate) Then
      ResolveNodeExe = candidate
      Exit Function
    End If
  Next

  ResolveNodeExe = ""
End Function
