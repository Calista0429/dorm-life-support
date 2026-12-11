// Optional local visual QA renderer. Requires Qt 6 Core/Gui/Svg.
#include <QtGui/QGuiApplication>
#include <QtGui/QImage>
#include <QtGui/QPainter>
#include <QtSvg/QSvgRenderer>
#include <QtCore/QDir>
#include <QtCore/QFileInfo>
#include <iostream>
int main(int argc,char** argv){
  QGuiApplication app(argc,argv);
  if(argc!=3){std::cerr<<"Usage: render-svg input-directory output-directory\n";return 1;}
  QDir input(QString::fromLocal8Bit(argv[1])),output(QString::fromLocal8Bit(argv[2]));
  if(!output.exists())QDir().mkpath(output.absolutePath());
  int count=0;
  for(const auto& item:input.entryList({"*.svg"},QDir::Files,QDir::Name)){
    QSvgRenderer renderer(input.absoluteFilePath(item));
    if(!renderer.isValid()){std::cerr<<"Invalid SVG\n";return 2;}
    QImage image(renderer.defaultSize()*2,QImage::Format_ARGB32_Premultiplied);image.fill(Qt::transparent);
    QPainter painter(&image);painter.setRenderHint(QPainter::Antialiasing);painter.setRenderHint(QPainter::TextAntialiasing);renderer.render(&painter);painter.end();
    if(!image.save(output.absoluteFilePath(QFileInfo(item).completeBaseName()+".png"))){std::cerr<<"PNG save failed\n";return 3;}count++;
  }
  std::cout<<"Rendered "<<count<<" SVG artboards\n";
}
