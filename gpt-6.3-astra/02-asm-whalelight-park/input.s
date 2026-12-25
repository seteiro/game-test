// Key codes are hardware positions, independent of the active IME.
.macro switchField field
 get w8,\field
 eor w8,w8,#1
 put w8,\field
.endm
.macro bind code,target
 cmp w0,#\code
 b.eq \target
.endm
key:
 bind 12,turnLeft       // Q
 bind 14,turnRight      // E
 bind 0,panLeft         // A
 bind 2,panRight        // D
 bind 13,panUp          // W
 bind 1,panDown         // S
 bind 123,panLeft
 bind 124,panRight
 bind 125,panDown
 bind 126,panUp
 bind 6,toggleZoom
 bind 3,toggleFollow
 bind 45,toggleLight
 bind 46,toggleMute
 bind 11,toggleTheme
 bind 49,togglePause
 bind 4,toggleHUD
 bind 15,resetPark
 bind 27,cheaper
 bind 24,dearer
 bind 36,skipBuild
 bind 53,endPlay
 bind 35,launchFirework
 bind 29,homeView
 bind 23,rideFive
 sub w0,w0,#18
 cmp w0,#4
 b.lo toggleRide
 ret
rideFive:
 mov w0,#4
toggleRide:
 put w0,SEL
 get w1,CLOSED
 mov w2,#1
 lsl w2,w2,w0
 eor w1,w1,w2
 put w1,CLOSED
 ret
turnLeft:
 get w0,TURN
 sub w0,w0,#1
 b rotateCam
turnRight:
 get w0,TURN
 add w0,w0,#1
rotateCam:
 and w0,w0,#3
 put w0,TURN
 b homeOffset
homeView:
 put wzr,TURN
 put wzr,ZOOM
homeOffset:
 set CX,480
 set CY,334
 put wzr,FOLLOW
 ret
panLeft:
 mov w1,#24
 b shiftX
panRight:
 mov w1,#-24
shiftX:
 get w0,CX
 add w0,w0,w1
 put w0,CX
 put wzr,FOLLOW
 b limitCam
panUp:
 mov w1,#24
 b shiftY
panDown:
 mov w1,#-24
shiftY:
 get w0,CY
 add w0,w0,w1
 put w0,CY
 put wzr,FOLLOW
 b limitCam
toggleZoom:
 switchField ZOOM
 put wzr,FOLLOW
 ret
toggleFollow:
 get w0,TIME
 cmp w0,#1120
 b.lt 1f
 switchField FOLLOW
 put w8,ZOOM
 cbz w8,homeOffset
 b followCar
1: ret
toggleLight:
 get w0,SUN
 cbz w0,1f
 cmp w0,#1
 b.eq 2f
 put wzr,SUN
 ret
1:
 set SUN,1
 set DARK,256
 ret
2:
 set SUN,2
 put wzr,DARK
 ret
toggleMute:
 switchField MUTE
 ret
toggleTheme:
 switchField NOBGM
 ret
togglePause:
 switchField PAUSED
 ret
toggleHUD:
 switchField HIDE
 ret
cheaper:
 get w1,PRICE
 cmp w1,#1
 b.le 1f
 sub w1,w1,#1
 put w1,PRICE
1: ret
dearer:
 get w1,PRICE
 cmp w1,#24
 b.ge 1f
 add w1,w1,#1
 put w1,PRICE
1: ret
endPlay:
 set FINISH,1
 ret
skipBuild:
 enter
 put wzr,PAUSED
1:
 get w0,TIME
 cmp w0,#OPENING
 b.ge 2f
 bl tick
 b 1b
2: leave
launchFirework:
 get w8,TIME
 put w8,BOOM
 set FX,3
 ret
// Dispatch the nine controls on the lower strip. On the map, click a
// ride for a close view and click empty water to reset the pan.
click:
 cmp w0,#960
 b.hs 99f
 cmp w1,#600
 b.hs 99f
 get w2,HIDE
 cbnz w2,5f
 get w2,TIME
 cmp w2,#1390
 b.lt 5f
 cmp w1,#546
 b.lt 5f
 cmp w1,#572
 b.gt 99f
 cmp w0,#135
 b.lt 99f
 cmp w0,#530
 b.ge 1f
 sub w0,w0,#135
 mov w1,#78
 udiv w0,w0,w1
 cmp w0,#5
 b.lt toggleRide
 ret
1:
 cmp w0,#574
 b.lt cheaper
 cmp w0,#617
 b.lt dearer
 cmp w0,#685
 b.lt toggleLight
 cmp w0,#755
 b.lt launchFirework
 cmp w0,#830
 b.lt resetPark
 ret
5:
 mov w10,w0
 mov w11,w1
 get w8,ZOOM
 cbz w8,6f
 asr w10,w10,#1
 asr w11,w11,#1
 add w10,w10,#240
 add w11,w11,#150
6:
 A x12,centers
 mov w13,#0
 mov w14,#7056
 mov w15,#-1
7:
 ldrsh w0,[x12],#2
 ldrsh w1,[x12],#2
 ldrsh w2,[x12],#2
 project w0,w1,w2
 sub w0,w0,w10
 sub w1,w1,w11
 mul w0,w0,w0
 madd w0,w1,w1,w0
 cmp w0,w14
 csel w14,w0,w14,lt
 csel w15,w13,w15,lt
 add w13,w13,#1
 cmp w13,#5
 b.lt 7b
 tbnz w15,#31,homeView
 put w15,SEL
 A x12,centers
 mov w8,#6
 madd x12,x15,x8,x12
 ldrsh w0,[x12],#2
 ldrsh w1,[x12],#2
 ldrsh w2,[x12]
 project w0,w1,w2
 get w8,CX
 get w9,CY
 sub w8,w8,w0
 sub w9,w9,w1
 add w8,w8,#480
 add w9,w9,#300
 put w8,CX
 put w9,CY
 set ZOOM,1
 put wzr,FOLLOW
 b limitCam
99: ret
.const
.p2align 1
centers:
 .short -214,-146,105, 0,-253,89, -174,121,44, 177,130,62, 251,-88,77
.text
.p2align 2
