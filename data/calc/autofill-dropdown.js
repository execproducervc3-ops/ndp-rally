//Javascript code for dropdown functionally
$(document).ready(function(){
    $('#category').on('change', function(){
         //var categoryID = $(this).val();
		var categoryID = $("#category option:selected").val();
		
        if(categoryID){
            $.ajax({
                type:'POST',
                url:'ajaxPHPData.php',
                data:'cat_id='+categoryID,
                success:function(html){
                    $('#type').html(html);
                    $('#city').html('<option value="">Select type first</option>'); 
                }
            }); 
        }else{
            $('#type').html('<option value="">Select category first</option>');
            $('#city').html('<option value="">Select type first</option>'); 
        }
    });
    
    $('#type').on('change', function(){
        var typeID = $(this).val();
		//var typeID = $("#type option:selected").val();
        if(typeID){
            $.ajax({
                type:'POST',
                url:'ajaxPHPData.php',
                data:'hscode1='+typeID,
                success:function(html){
                  $('#city').html(html);
                }
            }); 
        }else{
            $('#city').html('<option value="">Select state first</option>'); 
        }
    });
});