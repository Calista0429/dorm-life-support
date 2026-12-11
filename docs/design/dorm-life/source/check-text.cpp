#include <QtGui/QGuiApplication>
#include <QtGui/QFont>
#include <QtGui/QFontMetricsF>
#include <QtCore/QJsonDocument>
#include <QtCore/QJsonObject>
#include <QtCore/QJsonArray>
#include <QtCore/QFile>
#include <iostream>
int count=0,issues=0;
void check(const QJsonObject& n,const QString& id){
 if(n["type"].toString()=="text"){
  count++;QFont f("PingFang SC");f.setPixelSize(n["size"].toInt());f.setWeight(static_cast<QFont::Weight>(n["weight"].toInt()));QFontMetricsF metrics(f);
  for(const auto& line:n["text"].toString().split('\n')){double actual=metrics.horizontalAdvance(line),available=n["w"].toDouble();if(actual>available+1){issues++;std::cout<<id.toStdString()<<" | "<<line.toStdString()<<" | "<<actual<<" > "<<available<<"\n";}}
 }
 for(const auto& child:n["children"].toArray())check(child.toObject(),id);
}
int main(int argc,char** argv){QGuiApplication app(argc,argv);if(argc!=2)return 1;QFile file(argv[1]);if(!file.open(QIODevice::ReadOnly))return 2;auto doc=QJsonDocument::fromJson(file.readAll());for(const auto& value:doc.object()["screens"].toArray()){auto s=value.toObject();check(s,s["id"].toString());}std::cout<<"Measured "<<count<<" text nodes; width overflows: "<<issues<<"\n";return issues?3:0;}
