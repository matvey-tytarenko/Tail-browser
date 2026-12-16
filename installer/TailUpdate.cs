using System;
using System.IO;
using System.Windows.Forms;
using System.Drawing;
using System.Diagnostics;
using System.Security.Cryptography;
using System.Threading;

class TailUpdate {
 static readonly string dir=AppDomain.CurrentDomain.BaseDirectory;
 static string Local(string name){return Path.Combine(dir,name);}
 static void Log(string text){
  try{File.AppendAllText(Path.GetFullPath(Local(@"..\..\update.log")),DateTime.UtcNow.ToString("o")+" "+text+Environment.NewLine);}catch{}
 }
 static string Digest(FileStream file){
  using(var sha=SHA256.Create())return BitConverter.ToString(sha.ComputeHash(file)).Replace("-","").ToLowerInvariant();
 }
 static Process Start(string file,string args){
  return Process.Start(new ProcessStartInfo(file,args){UseShellExecute=false,WorkingDirectory=Path.GetDirectoryName(file)});
 }
 [STAThread] static void Main(string[] args){
  if(args.Length!=3)return;
  Application.EnableVisualStyles();
  var form=new Form{Text="Обновление Tail",Width=406,Height=148,ControlBox=false,FormBorderStyle=FormBorderStyle.FixedDialog,StartPosition=FormStartPosition.CenterScreen,BackColor=Color.FromArgb(30,28,47),ForeColor=Color.White};
  var label=new Label{Left=22,Top=20,Width=360,Height=38,Font=new Font("Segoe UI",11),Text="Устанавливаем Tail "+args[1]+"…"};
  form.Controls.Add(label);
  form.Controls.Add(new ProgressBar{Left=22,Top=67,Width=346,Height=6,Style=ProgressBarStyle.Marquee});

  var context=new ApplicationContext();
  var thread=new Thread(delegate(){
   bool restart=false;
   string app=null;
   try{
    using(var parent=Process.GetProcessById(int.Parse(args[0]))){
     app=parent.MainModule.FileName;
     if(!String.Equals(Path.GetFileName(app),"Tail.exe",StringComparison.OrdinalIgnoreCase))return;
     var installer=Local("Tail-Setup-x64.exe");
     using(var stream=File.Open(installer,FileMode.Open,FileAccess.Read,FileShare.Read)){
      if(Digest(stream)!=args[2])throw new Exception("Checksum");
      File.WriteAllText(Local("ready"),"ready");
      if(!parent.WaitForExit(90000)||!File.Exists(Local("install")))return;
      restart=true;
      form.BeginInvoke(new Action(delegate(){form.Show();form.Activate();}));
      Log("install "+args[1]);
      using(var setup=Start(installer,"/S /currentuser --updated")){
       if(!setup.WaitForExit(90000)){
        form.BeginInvoke(new Action(delegate(){label.Text="Установка занимает больше времени. Проверьте окна Windows.";label.Font=new Font("Segoe UI",9);}));
        setup.WaitForExit();
       }
       Log("installer exit "+setup.ExitCode);
       if(setup.ExitCode!=0)throw new Exception("Installer error "+setup.ExitCode);
      }
     }
    }
    var v=FileVersionInfo.GetVersionInfo(app);
    if(v.FileMajorPart+"."+v.FileMinorPart+"."+v.FileBuildPart!=args[1])throw new Exception("Version unchanged");
   }catch(Exception e){
    Log("update failed "+e.Message);
    if(restart)try{File.WriteAllText(Local(@"..\..\update-failed"),"failed");}catch{}
   }
   if(restart){
    try{
     form.BeginInvoke(new Action(delegate(){label.Text="Запускаем Tail…";}));
     using(var browser=Start(app,"--updated")){
      if(browser.WaitForExit(2500))throw new Exception("Browser exited early");
     }
     Log("restarted");
    }catch(Exception e){
     Log("restart failed "+e.Message);
     MessageBox.Show("Не удалось перезапустить Tail. Откройте браузер вручную. Если он не запускается, установите Tail заново из последнего релиза на GitHub.","Tail");
    }
   }
  });
  var timer=new System.Windows.Forms.Timer{Interval=150};
  timer.Tick+=delegate{if(!thread.IsAlive){timer.Stop();form.Close();context.ExitThread();}};
  var handle=form.Handle;
  thread.Start();
  timer.Start();
  Application.Run(context);
 }
}
