// WhaleLight. x27 = BGRA framebuffer, x28 = simulation and camera.
// The small leaf rasterizers own x0..x17. x18 is reserved by Darwin.
.macro A dst,symbol
 adrp \dst,\symbol@PAGE
 add \dst,\dst,\symbol@PAGEOFF
.endm
.macro I dst,num
 movz \dst,#((\num)&65535)
 movk \dst,#(((\num)>>16)&65535),lsl #16
.endm
.macro enter
 stp x29,x30,[sp,#-80]!
 mov x29,sp
 stp x19,x20,[sp,#16]
 stp x21,x22,[sp,#32]
 stp x23,x24,[sp,#48]
 stp x25,x26,[sp,#64]
.endm
.macro leave
 ldp x19,x20,[sp,#16]
 ldp x21,x22,[sp,#32]
 ldp x23,x24,[sp,#48]
 ldp x25,x26,[sp,#64]
 ldp x29,x30,[sp],#80
 ret
.endm
.macro get dst,field
 ldr \dst,[x28,#\field]
.endm
.macro put src,field
 str \src,[x28,#\field]
.endm
.macro set field,value
 mov w8,#\value
 put w8,\field
.endm
.macro plus dst,src,val
 add \dst,\src,#\val
.endm
.equ TIME,0
.equ TURN,4
.equ CX,8
.equ CY,12
.equ ZOOM,16
.equ DARK,20
.equ CLOSED,24
.equ PRICE,28
.equ GUESTS,32
.equ SALES,36
.equ RIDERS,40
.equ SNACKS,44
.equ PAUSED,48
.equ MUTE,52
.equ NOBGM,56
.equ HIDE,60
.equ SMOKE,64
.equ FINISH,68
.equ SHOW,72
.equ BOOM,76
.equ TRACK,80
.equ SPD,84
.equ MODE,88
.equ SUN,92
.equ SEL,96
.equ HEIGHT,100
.equ PROG,104
.equ AUDIOOK,108
.equ FILLCOUNT,112
.equ FX,116
.equ FRAMECOUNT,120
.equ FOLLOW,124
.equ GROW,128
.equ CHECKINS,132
.equ PHASE,144
.equ QUEUES,176
.equ ABOARD,200
.equ OPENING,1260
.equ LENGTH,2760
.equ SIZE,2304000
.equ INK,0x193457
.equ BLUE,0x295778
.equ MINT,0x48dcd0
.equ FOAM,0xaffff1
.equ MILK,0xfff2ce
.equ CORAL,0xf85055
.equ ROSE,0xad284e
.equ SUNSET,0xff9954
.equ HONEY,0xffc34e
.equ GOLD,0xc97130
.equ LEMON,0xffFFEE88
.equ IVORY,0xffFFFBE4
.equ ICE,0xff6AFFF3
.equ NEON,0xffff7280
.zerofill __DATA,__bss,canvas,SIZE,6
.zerofill __DATA,__bss,zmap,SIZE,6
.zerofill __DATA,__bss,zoomcopy,SIZE,6
.zerofill __DATA,__bss,state,256,4
.zerofill __DATA,__bss,wave,4096,4
.const
.p2align 3
period: .double 0.006135923151542565
.text
.p2align 2
makeSines:
 enter
 A x19,wave
 mov w20,#0
1:
 A x0,period
 ldr d0,[x0]
 scvtf d1,w20
 fmul d0,d0,d1
 bl _sin
 mov w0,#1024
 scvtf d1,w0
 fmul d0,d0,d1
 fcvtns w0,d0
 str w0,[x19,x20,lsl #2]
 add w20,w20,#1
 cmp w20,#1024
 b.lo 1b
 leave
// angle in turns/1024, signed output. x16 and x17 are scratch.
.macro sine out,angle,amp,offset=0
 add w16,\angle,#\offset
 and w16,w16,#1023
 A x17,wave
 ldr w16,[x17,x16,lsl #2]
 mov w17,#\amp
 mul w16,w16,w17
 add w16,w16,#512
 asr \out,w16,#10
.endm
.macro sinr out,angle,amp,offset=0
 add w16,\angle,#\offset
 and w16,w16,#1023
 A x17,wave
 ldr w16,[x17,x16,lsl #2]
 mul w16,w16,\amp
 add w16,w16,#512
 asr \out,w16,#10
.endm
.macro rng reg
 I w16,1664525
 I w17,1013904223
 madd \reg,\reg,w16,w17
.endm
