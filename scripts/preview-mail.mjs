import {isDocument,readDocument} from '../shared/rich-document.js';
export async function sendPreviewMail(config,message,env=process.env) {
  const host=config?.host||env.SMTP_HOST,port=Number(config?.port||env.SMTP_PORT||587);
  const user=config?config.user:env.SMTP_USER;
  const password=config?config.password:env.SMTP_PASSWORD,from=config?.from||env.SMTP_FROM;
  if(!host||!from||![465,587].includes(port))throw new Error('SMTP is not configured');
  const {default:nodemailer}=await import('nodemailer');
  const smtp=nodemailer.createTransport({host,port,secure:port===465,requireTLS:true,
    auth:user?{user,pass:password}:undefined,tls:{minVersion:'TLSv1.2'},connectionTimeout:9000,
    socketTimeout:15000,disableFileAccess:true,disableUrlAccess:true,logger:false,debug:false});
  const rich=isDocument(message.body)?readDocument(message.body):null;
  try{await smtp.sendMail({from,to:message.to,subject:message.subject,text:rich?.text??message.body,...(rich?{html:rich.html}:{})});}finally{smtp.close();}
}
